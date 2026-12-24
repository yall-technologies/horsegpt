-- An ad that uses a photo already in another member's live ad does not go live until staff decide. Additive.
-- Undo: supabase/undo/UNDO_20261224141000_horsegpt_ad_photo_match.sql
-- The server reads each photo into a 256-bit print; members can't write or read prints. The match itself is made here, in the
-- database, so no other way of putting an ad up gets past it. Changes no ad and no member data.
create table if not exists horsegpt.listing_photo_hashes (
  id uuid primary key default gen_random_uuid(),
  path text not null unique check (char_length(path) <= 300),
  listing_id uuid not null,
  owner_id uuid not null,
  phash bit(256),
  plain boolean not null default false,
  matched_listing_id uuid,
  review text check (review in ('waiting', 'allowed', 'refused')),
  created_at timestamptz not null default now()
);
comment on column horsegpt.listing_photo_hashes.phash is 'Empty while the server is still reading the photo';
comment on column horsegpt.listing_photo_hashes.plain is 'A blank or one-color picture, which would look like every other blank picture; never matched';
create index if not exists idx_listing_photo_hashes_listing on horsegpt.listing_photo_hashes (listing_id);
create index if not exists idx_listing_photo_hashes_matched on horsegpt.listing_photo_hashes (matched_listing_id) where matched_listing_id is not null;
create index if not exists idx_listing_photo_hashes_waiting on horsegpt.listing_photo_hashes (created_at) where review = 'waiting';
alter table horsegpt.listing_photo_hashes enable row level security;
alter table horsegpt.listing_photo_hashes force row level security;
drop policy if exists listing_photo_hashes_admin on horsegpt.listing_photo_hashes;
create policy listing_photo_hashes_admin on horsegpt.listing_photo_hashes for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.listing_photo_hashes from public, anon, authenticated;
grant select on horsegpt.listing_photo_hashes to authenticated;
grant select, insert, update, delete on horsegpt.listing_photo_hashes to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ad_photo_match', '"hold"'::jsonb, false, true, 'hold: an ad with a photo from another member''s live ad waits for staff. off: photos are not compared.', 'text', null, null, 4, false, 'Photos copied from another ad', 'Marketplace', null),
  ('ad_photo_match_bits', '40'::jsonb, false, true, 'How different two photos may be and still count as the same one, out of 256. Higher catches more edited copies.', 'integer', 0, 64, null, false, 'Photo match looseness', 'Marketplace', null)
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'marketplace', s.category, s.value_kind,
       case when s.value_kind = 'integer' then jsonb_build_object('min', s.min_value, 'max', s.max_value) else jsonb_build_object('max_length', s.max_length) end,
       s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key in ('ad_photo_match', 'ad_photo_match_bits')
on conflict (key) do nothing;

create or replace function horsegpt.ad_photo_check_on()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from horsegpt.system_settings where key = 'ad_photo_match'), 'hold') <> 'off';
$$;

-- The live ad of somebody else that already shows this photo. The same page or the same horse record is not somebody else.
create or replace function horsegpt.ad_photo_match(p_path text, p_seller uuid, p_profile uuid, p_animal uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select l.id
    from horsegpt.listing_photo_hashes mine
    join horsegpt.listing_photo_hashes h
      on h.phash is not null and not h.plain and h.owner_id <> mine.owner_id
     and bit_count(h.phash # mine.phash) <= coalesce(horsegpt.setting_int('ad_photo_match_bits'), 0)
    join horsegpt.listings l
      on l.id = h.listing_id and l.status in ('active', 'pending') and l.expires_at > now()
     and l.photos @> jsonb_build_array(jsonb_build_object('path', h.path))
   where mine.path = p_path and mine.phash is not null and not mine.plain and l.seller_id <> p_seller
     and (p_profile is null or l.profile_id is distinct from p_profile)
     and (p_animal is null or l.animal_id is distinct from p_animal)
   order by bit_count(h.phash # mine.phash), l.created_at
   limit 1;
$$;

create or replace function horsegpt.guard_ad_photos()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_path text; h horsegpt.listing_photo_hashes%rowtype;
begin
  if (select auth.uid()) is null or new.status not in ('active', 'pending') or not horsegpt.ad_photo_check_on() then return new; end if;
  for v_path in select e ->> 'path' from jsonb_array_elements(new.photos) e loop
    -- A photo this ad was already live with is left alone.
    if tg_op = 'UPDATE' and old.status in ('active', 'pending') and old.photos @> jsonb_build_array(jsonb_build_object('path', v_path)) then continue; end if;
    select * into h from horsegpt.listing_photo_hashes where path = v_path;
    if h.phash is null then
      raise exception 'HG_AD_CHECK: A photo couldn''t be checked, so the ad isn''t live yet. Try again, or use a different photo.' using errcode = 'P0001';
    end if;
    if h.review is distinct from 'allowed' and horsegpt.ad_photo_match(v_path, new.seller_id, new.profile_id, new.animal_id) is not null then
      raise exception 'HG_AD_MATCH: One of these photos is already in another member''s ad, so this one is waiting for HorseGPT staff to look at it.' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;
-- Named to run after guard_listing.
drop trigger if exists zz_guard_ad_photos on horsegpt.listings;
create trigger zz_guard_ad_photos before insert or update of status, photos on horsegpt.listings
  for each row execute function horsegpt.guard_ad_photos();

-- Puts a refused ad's matching photos in the staff queue. Says how many matched. A photo staff already decided stays decided.
create or replace function horsegpt.ad_photo_hold(p_listing uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  with found as (
    select h.id, horsegpt.ad_photo_match(h.path, l.seller_id, l.profile_id, l.animal_id) other
      from horsegpt.listings l
      join horsegpt.listing_photo_hashes h on l.photos @> jsonb_build_array(jsonb_build_object('path', h.path)) and h.listing_id = l.id
     where l.id = p_listing and h.review is distinct from 'allowed')
  update horsegpt.listing_photo_hashes h set matched_listing_id = f.other, review = coalesce(h.review, 'waiting')
    from found f where h.id = f.id and f.other is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Photos in live ads the server has not read yet, oldest first, so ads from before this check are compared too.
create or replace function horsegpt.ad_photos_unread(p_limit integer)
returns table (path text, listing_id uuid, owner_id uuid) language sql stable security definer set search_path = '' as $$
  select e ->> 'path', l.id, l.seller_id
    from horsegpt.listings l cross join lateral jsonb_array_elements(l.photos) e
   where l.status in ('active', 'pending') and l.expires_at > now()
     and not exists (select 1 from horsegpt.listing_photo_hashes h where h.path = e ->> 'path')
   order by l.created_at limit p_limit;
$$;

-- Staff's answer for one waiting ad: allow it, allow it and take the other ad down, or keep it down. Logged with the reason.
create or replace function horsegpt.admin_photo_match_decide(p_listing uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_ad horsegpt.listings%rowtype; v_other horsegpt.listings%rowtype; v_others uuid[];
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can decide this' using errcode = '42501'; end if;
  if p_action not in ('allow', 'allow_take_down', 'refuse') then raise exception 'HG_BAD_ACTION' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < coalesce(horsegpt.setting_int('audit_reason_min'), 1) then
    raise exception 'HG_REASON: write a reason' using errcode = '22023';
  end if;
  select * into v_ad from horsegpt.listings where id = p_listing for update;
  select array_agg(distinct matched_listing_id) into v_others from horsegpt.listing_photo_hashes where listing_id = p_listing and review = 'waiting';
  if v_ad.id is null or v_others is null then raise exception 'HG_NOT_OPEN: already decided' using errcode = '22023'; end if;
  update horsegpt.listing_photo_hashes set review = case when p_action = 'refuse' then 'refused' else 'allowed' end
   where listing_id = p_listing and review = 'waiting';
  if p_action = 'allow_take_down' then
    for v_other in update horsegpt.listings set status = 'withdrawn' where id = any (v_others) and status in ('active', 'pending') returning * loop
      perform horsegpt.notify(v_other.seller_id, 'safety', 'ad_photo_taken_down', 'Your ad "' || left(v_other.title, 120) || '" was taken down',
        'Its photos belong to another member''s ad. Use your own photos to put it back up, or write to Support.', '/market/mine');
    end loop;
  end if;
  perform horsegpt.audit_write('ad_photo_' || p_action, 'listing', p_listing::text, jsonb_build_object('review', 'waiting'),
    jsonb_build_object('review', p_action, 'other_ads', to_jsonb(v_others)), p_reason);
  perform horsegpt.notify(v_ad.seller_id, 'safety', 'ad_photo_decided',
    case when p_action = 'refuse' then 'Your ad "' || left(v_ad.title, 120) || '" can''t use those photos' else 'Your ad "' || left(v_ad.title, 120) || '" is ready to go live' end,
    case when p_action = 'refuse' then 'They are in another member''s ad. Add your own photos, then publish it.' else 'We looked at the photos. Open My ads and publish it.' end, '/market/mine');
end $$;

-- Once a photo is being checked, the file behind it can't be swapped. A new photo always gets a new name.
create or replace function horsegpt.ad_photo_locked(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.ad_photo_check_on() and exists (select 1 from horsegpt.listing_photo_hashes where path = p_name);
$$;
drop policy if exists horsegpt_listings_keep_checked_insert on storage.objects;
create policy horsegpt_listings_keep_checked_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'listings' or not horsegpt.ad_photo_locked(name));
drop policy if exists horsegpt_listings_keep_checked_update on storage.objects;
create policy horsegpt_listings_keep_checked_update on storage.objects as restrictive for update to authenticated
  using (bucket_id <> 'listings' or not horsegpt.ad_photo_locked(name))
  with check (bucket_id <> 'listings' or not horsegpt.ad_photo_locked(name));

revoke all on function horsegpt.ad_photo_check_on() from public, anon, authenticated;
revoke all on function horsegpt.ad_photo_match(text, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function horsegpt.guard_ad_photos() from public, anon, authenticated;
revoke all on function horsegpt.ad_photo_hold(uuid) from public, anon, authenticated;
revoke all on function horsegpt.ad_photos_unread(integer) from public, anon, authenticated;
revoke all on function horsegpt.admin_photo_match_decide(uuid, text, text) from public, anon;
revoke all on function horsegpt.ad_photo_locked(text) from public, anon;
grant execute on function horsegpt.ad_photo_check_on(), horsegpt.ad_photo_hold(uuid), horsegpt.ad_photos_unread(integer) to service_role;
grant execute on function horsegpt.admin_photo_match_decide(uuid, text, text), horsegpt.ad_photo_locked(text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('listing_photo_hashes', 'id', '{id}', 'listing_offer_order', 'listing_photo_hash', null, null, 'owner_id', 'belongs_to', true, true, 'Photo prints of ads, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists listing_photo_hashes_node on horsegpt.listing_photo_hashes;
create trigger listing_photo_hashes_node after delete on horsegpt.listing_photo_hashes for each row execute function core.sync_node_trigger();

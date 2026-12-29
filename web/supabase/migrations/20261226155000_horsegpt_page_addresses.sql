-- HorsePages: every page a member runs in one list, a short address they pick for each, and finding anybody's page by name.
-- An old address keeps working and sends people to the new one. Changes no page, horse or listing that exists today.
-- It also closes the door behind the old "List a HorsePage" form, whose pages the new list can't show. The function itself stays, because
-- the live database step refuses to drop anything.
-- Undo: web/supabase/undo/UNDO_20261226155000_horsegpt_page_addresses.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('page_addresses_per_day', '10'::jsonb, false, false, 'How many new short addresses one member can pick for their pages in a day.', 'integer', 1, 200, false, 'New page addresses a day', 'Directory', 'addresses'),
  ('page_addresses_kept', '10'::jsonb, false, false, 'How many short addresses, old ones that still work included, one page can hold.', 'integer', 1, 100, false, 'Addresses one page can hold', 'Directory', 'addresses')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'horsepages', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('page_addresses_per_day', 'page_addresses_kept')
on conflict (key) do nothing;

-- Stops with a code the screen turns into plain words.
create or replace function horsegpt.biz_need(p_ok boolean, p_code text)
returns void language plpgsql immutable set search_path = '' as $$
begin
  if not coalesce(p_ok, false) then raise exception '%', p_code using errcode = case when p_code in ('HG_NOT_YOURS', 'HG_SIGN_IN', 'HG_ADULTS') then '42501' when p_code like '%LIMIT%' then '54000' else '22023' end; end if;
end $$;
-- True when the member runs this claimed page: its owner, somebody acting for them, or an active admin of its team.
create or replace function horsegpt.runs_business(p_page uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.profiles p where p.id = p_page and not p.is_minor and p.claim_status in ('claimed', 'verified')
    and (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id)
      or exists (select 1 from horsegpt.org_members m where m.profile_id = p.id and m.user_id = (select auth.uid()) and m.status = 'active' and m.role = 'admin')));
$$;
revoke all on function horsegpt.biz_need(boolean, text) from public, anon, authenticated;
revoke all on function horsegpt.runs_business(uuid) from public, anon;
grant execute on function horsegpt.runs_business(uuid) to authenticated;

-- The register's row for a page or horse I run, or nothing. A child picks no address, for a page or for a horse: a name in an address points at them.
create or replace function horsegpt.horsepage_mine(p_kind text, p_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select t.thing_uuid from ident.things t
   where t.home_key = p_id::text and t.merged_into is null and (select auth.uid()) is not null
     and ((p_kind = 'horse' and t.home_table = 'horsegpt.animals'
           and exists (select 1 from horsegpt.animals a where a.id = p_id and a.owner_id = (select auth.uid()) and not horsegpt.is_minor_account(a.owner_id)))
       or (p_kind = 'page' and t.home_table = 'horsegpt.profiles'
           and exists (select 1 from horsegpt.profiles p where p.id = p_id and not p.is_minor and horsegpt.runs_business(p.id))));
$$;

-- Picks a short address. The words are the member's own, tidied to small letters, numbers and dashes.
create or replace function horsegpt.horsepage_address(p_kind text, p_id uuid, p_address text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_thing uuid; v_slug text; v_hit core.slug_history%rowtype; v_taken boolean;
begin
  perform horsegpt.biz_need(v_me is not null and horsegpt.is_member(), 'HG_SIGN_IN');
  v_thing := horsegpt.horsepage_mine(p_kind, p_id);
  perform horsegpt.biz_need(v_thing is not null, 'HG_NOT_YOURS');
  v_slug := btrim(regexp_replace(lower(btrim(coalesce(p_address, ''))), '[^a-z0-9]+', '-', 'g'), '-');
  perform horsegpt.biz_need(char_length(v_slug) between 3 and 60 and v_slug not in
    ('admin', 'api', 'studio', 'login', 'sign-in', 'join', 'claim', 'settings', 'feed', 'corral', 'pay', 'wallet', 'apps', 'chat', 'horsegpt', 'support', 'staff', 'help'), 'HG_BAD_ADDRESS');
  perform pg_advisory_xact_lock(hashtextextended('page_address:' || v_slug, 0));
  perform pg_advisory_xact_lock(hashtextextended('page_address_by:' || v_me::text, 0));
  select h.* into v_hit from core.slug_history h where h.namespace = p_kind and h.slug = v_slug;
  v_taken := (v_hit.id is not null and v_hit.thing_uuid <> v_thing)
    or (p_kind = 'page' and exists (select 1 from horsegpt.profiles p where p.slug = v_slug and p.id <> p_id));
  perform horsegpt.biz_need(not v_taken, 'HG_ADDRESS_TAKEN');
  if v_hit.is_current then return v_slug; end if;
  if v_hit.id is null then
    perform horsegpt.biz_need((select count(*) from core.slug_history h join ident.things t on t.thing_uuid = h.thing_uuid
      where t.owner_user_id = v_me and h.created_at > now() - interval '1 day') < horsegpt.setting_int('page_addresses_per_day', 10), 'HG_ADDRESS_LIMIT');
    perform horsegpt.biz_need((select count(*) from core.slug_history h where h.thing_uuid = v_thing) < horsegpt.setting_int('page_addresses_kept', 10), 'HG_ADDRESS_FULL');
  end if;
  update core.slug_history h set is_current = false where h.namespace = p_kind and h.thing_uuid = v_thing and h.is_current;
  if v_hit.id is null then insert into core.slug_history (thing_uuid, namespace, slug, is_current) values (v_thing, p_kind, v_slug, true);
  else update core.slug_history h set is_current = true where h.id = v_hit.id; end if;
  return v_slug;
end $$;

-- Every page and horse I run. "old" are the addresses that still send people here.
create or replace function horsegpt.my_horsepages()
returns table (kind text, id uuid, name text, sort_of text, place text, seen_by text, slug text, address text, old text[], fixed boolean)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select 'page' as kind, p.id, p.name, p.kind::text as sort_of, nullif(concat_ws(', ', p.city, p.state), '') as place, p.audience as seen_by, p.slug, p.is_minor as fixed, 'horsegpt.profiles' as home
      from horsegpt.profiles p where (p.owner_id = (select auth.uid()) or horsegpt.can_act_for(p.owner_id) or horsegpt.is_team_admin(p.id)) and p.hidden_at is null and p.claim_status <> 'unclaimed'
    union all
    select 'horse', a.id, coalesce(nullif(a.barn_name, ''), a.name), 'horse', case when a.barn_name <> a.name then a.name end, a.audience, null, horsegpt.is_minor_account(a.owner_id), 'horsegpt.animals'
      from horsegpt.animals a where a.owner_id = (select auth.uid()) and a.hidden_at is null and a.id <> all (horsegpt.my_merged_copies()))
  select m.kind, m.id, m.name, m.sort_of, m.place, m.seen_by, m.slug,
         (select h.slug from core.slug_history h where h.thing_uuid = t.thing_uuid and h.namespace = m.kind and h.is_current),
         coalesce((select array_agg(h.slug order by h.created_at desc) from core.slug_history h where h.thing_uuid = t.thing_uuid and h.namespace = m.kind and not h.is_current), '{}'), m.fixed
    from mine m left join ident.things t on t.home_table = m.home and t.home_key = m.id::text and t.merged_into is null
   order by m.kind desc, lower(m.name) limit 500;
$$;

-- Where a short address leads: a page's own address, or a horse's number. Only for somebody who may know the record exists;
-- the page itself then decides what it shows.
create or replace function horsegpt.horsepage_home(p_thing uuid)
returns table (kind text, ref text) language sql stable security definer set search_path = '' as $$
  select 'page', p.slug from ident.things t join horsegpt.profiles p on p.id::text = t.home_key where t.thing_uuid = p_thing and t.home_table = 'horsegpt.profiles' and core.thing_visible(t.thing_uuid)
  union all
  select 'horse', a.id::text from ident.things t join horsegpt.animals a on a.id::text = t.home_key where t.thing_uuid = p_thing and t.home_table = 'horsegpt.animals' and core.thing_visible(t.thing_uuid);
$$;

-- Anybody's page by name or town. Runs as the member asking, so each page's own rule decides who finds it.
create or replace function horsegpt.horsepages_find(p_q text)
returns table (kind text, id uuid, name text, sort_of text, place text, ref text, thing uuid, claimed boolean)
language sql stable security invoker set search_path = '' as $$
  with typed as (select btrim(replace(replace(coalesce(p_q, ''), '%', ''), '_', '')) as t), ask as (select '%' || t || '%' as w from typed where char_length(t) >= 2),
  found as (
    select 'page' as kind, p.id, p.name, p.kind::text as sort_of, nullif(concat_ws(', ', p.city, p.state), '') as place, p.slug as ref, 'horsegpt.profiles' as home, p.claim_status not in ('unclaimed', 'pending') as claimed
      from horsegpt.profiles p, ask where p.name ilike ask.w or p.city ilike ask.w
    union all
    select 'horse', a.id, a.name, 'horse', nullif(concat_ws(' · ', a.barn_name, a.breed), ''), a.id::text, 'horsegpt.animals', a.claim_status = 'claimed'
      from horsegpt.animals a, ask where a.name ilike ask.w or a.barn_name ilike ask.w)
  select f.kind, f.id, f.name, f.sort_of, f.place, f.ref, t.thing_uuid, f.claimed
    from found f left join ident.things t on t.home_table = f.home and t.home_key = f.id::text and t.merged_into is null
   order by f.claimed desc, lower(f.name) limit 40;
$$;

revoke all on function horsegpt.horsepage_mine(text, uuid), horsegpt.horsepage_address(text, uuid, text), horsegpt.my_horsepages(), horsegpt.horsepage_home(uuid), horsegpt.horsepages_find(text) from public, anon, authenticated;
grant execute on function horsegpt.horsepage_address(text, uuid, text), horsegpt.my_horsepages(), horsegpt.horsepage_home(uuid), horsegpt.horsepages_find(text) to authenticated;

-- The old form is gone. Nobody can make a page the new list doesn't show.
revoke all on function horsegpt.horsepages_publish(text, text, text) from public, anon, authenticated;

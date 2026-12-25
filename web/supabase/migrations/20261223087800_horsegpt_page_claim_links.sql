-- Claiming a page by link. A link staff made proves the claim; a link another member made asks staff to check it first.
-- Changes no page anyone already holds.
-- Undo: web/supabase/undo/UNDO_20261223087800_horsegpt_page_claim_links.sql

create table horsegpt.link_claims (
  id uuid primary key default gen_random_uuid(),
  thing_uuid uuid not null,
  claimant uuid not null references auth.users(id) on delete cascade,
  invited_by uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (char_length(decision_note) <= 500),
  created_at timestamptz not null default now()
);
comment on table horsegpt.link_claims is 'Claims that came through another member''s link and wait for staff';
create unique index link_claims_one_pending on horsegpt.link_claims (thing_uuid, claimant) where status = 'pending';
create index link_claims_claimant_idx on horsegpt.link_claims (claimant, created_at desc);
create index link_claims_invited_by_idx on horsegpt.link_claims (invited_by);
create index link_claims_decided_by_idx on horsegpt.link_claims (decided_by);
create index link_claims_status_idx on horsegpt.link_claims (status, created_at desc);
alter table horsegpt.link_claims enable row level security;
alter table horsegpt.link_claims force row level security;
create policy link_claims_party on horsegpt.link_claims for select to authenticated
  using (claimant = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.link_claims from public, anon, authenticated;
grant select on horsegpt.link_claims to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('link_claims', 'id', '{id}', 'task_schedule_trip', 'link_claim', null, null, 'claimant', 'belongs_to', true, true,
        'Page claims that came by another member''s link, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger link_claims_node after delete on horsegpt.link_claims for each row execute function core.sync_node_trigger();

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('link_claims_per_day', '5'::jsonb, false, true, 'Claims through another member''s link one member can send staff in a day.', 'integer', 1, 100, false, 'Page claims by link a day', 'Members', 'claims')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'accounts-signin', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key = 'link_claims_per_day'
on conflict (key) do nothing;

-- The records that are somebody's page. Settings, papers, bills and other people's rows are in the register too, and are never claimed.
create or replace function horsegpt.claimable_page(p_thing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from ident.things t
     where t.thing_uuid = p_thing and t.merged_into is null
       and t.entity_type in ('person', 'organization', 'animal', 'place_venue', 'event_show')
       and t.home_table in ('ident.things', 'horsegpt.animals', 'horsegpt.profiles', 'horsegpt.horsepages_listings')
       and t.claim_status in ('unclaimed', 'pending_verification')
       -- A page nobody claimed yet is held by nobody or by staff. One a member already keeps is never handed on by a link.
       -- The register and the page's own row can disagree, so both have to say so.
       and not exists (
         select 1 from (
           select t.owner_user_id as keeper
           union all select h.owner_id from horsegpt.animals h where t.home_table = 'horsegpt.animals' and h.id::text = t.home_key
           union all select p.owner_id from horsegpt.profiles p where t.home_table = 'horsegpt.profiles' and p.id::text = t.home_key
           union all select l.owner_id from horsegpt.horsepages_listings l where t.home_table = 'horsegpt.horsepages_listings' and l.id::text = t.home_key
         ) held
          where held.keeper is not null and not exists (select 1 from horsegpt.admins a where a.user_id = held.keeper)
       )
  );
$$;

-- The live link behind a token, if it is for this page: made by staff, or by another member. A member's own link is never a proof.
-- A claim uses up every link made before it, so a page staff take back needs a new link.
create or replace function horsegpt.page_link(p_token text, p_entity uuid)
returns table (inviter uuid, intent text, campaign text, by_staff boolean)
language sql stable security definer set search_path = '' as $$
  select s.inviter_yalls_id, s.intent, s.campaign_tag,
         s.inviter_yalls_id is null or exists (select 1 from horsegpt.admins a where a.user_id = s.inviter_yalls_id)
    from horsegpt.smart_links s
   where p_token is not null and length(btrim(p_token)) > 0
     and s.token_hash = encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex')
     and s.expires_at > now()
     and s.inviter_yalls_id is distinct from (select auth.uid())
     and not exists (select 1 from horsegpt.profile_claim_binds b
                      where b.target_entity_uuid = horsegpt.graph_resolve_uuid(s.target_entity_uuid) and b.claimed_at > s.created_at)
     and not exists (select 1 from horsegpt.link_claims c
                      where c.thing_uuid = horsegpt.graph_resolve_uuid(s.target_entity_uuid) and c.status = 'approved' and c.decided_at > s.created_at)
     and (
       horsegpt.graph_resolve_uuid(s.target_entity_uuid) = horsegpt.graph_resolve_uuid(p_entity)
       or exists (
         select 1 from ident.things t
          where t.thing_uuid = s.target_entity_uuid and t.home_table = 'horsegpt.animals' and t.home_key = p_entity::text
       )
     );
$$;

create or replace function horsegpt.lane1_token_matches(p_token text, p_entity uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.page_link(p_token, p_entity) l where l.by_staff);
$$;

-- A barn name saved with a claim counts only while the member holds the horse. After staff take a horse back it proves nothing.
CREATE OR REPLACE FUNCTION horsegpt.lane1_horse_score(p_animal uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := (select auth.uid());
  v_first text; v_last text; v_auto integer;
  v_name text; v_barn text; v_sire text;
begin
  if v_uid is null then return 0; end if;
  v_auto := horsegpt.setting_int('match_auto_link_min', 95);
  select a.first_name, a.last_name into v_first, v_last from horsegpt.accounts a where a.user_id = v_uid;
  select a.name, a.barn_name, a.sire into v_name, v_barn, v_sire from horsegpt.animals a where a.id = p_animal;
  if exists (select 1 from horsegpt.lane1_name_memory m join horsegpt.animals h on h.id = m.animal_id
              where m.member_id = v_uid and m.animal_id = p_animal and h.owner_id = v_uid) then
    return v_auto;
  end if;
  if v_last is not null and lower(coalesce(v_barn, '')) like '%' || lower(v_last) || '%' then return 88; end if;
  if v_last is not null and lower(coalesce(v_name, '')) like '%' || lower(v_last) || '%' then return 80; end if;
  if v_first is not null and lower(coalesce(v_sire, '')) like '%' || lower(v_first) || '%' then return 70; end if;
  return 0;
end $function$;

-- Gives an open page to a member, on the page's own row too, so the page and the register agree.
create or replace function horsegpt.link_claim_give(p_member uuid, p_thing uuid, p_inviter uuid, p_intent text, p_campaign text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare t ident.things%rowtype; v_id uuid;
begin
  if not horsegpt.account_active(p_member) then
    raise exception 'HG_NOT_MEMBER: Only an active member can hold a page' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('link_claims:' || p_member::text, 0));
  select * into t from ident.things where thing_uuid = p_thing for update;
  if t.home_table = 'horsegpt.animals' then perform 1 from horsegpt.animals where id::text = t.home_key for update;
  elsif t.home_table = 'horsegpt.profiles' then perform 1 from horsegpt.profiles where id::text = t.home_key for update;
  elsif t.home_table = 'horsegpt.horsepages_listings' then perform 1 from horsegpt.horsepages_listings where id::text = t.home_key for update;
  end if;
  if t.thing_uuid is null or not horsegpt.claimable_page(p_thing) then
    raise exception 'HG_CLAIM_CLOSED: This page is not open to claim' using errcode = '42501';
  end if;
  v_id := horsegpt.promote_ident_to_yalls_id(p_member, p_thing, p_inviter, null, null, null, null, p_intent, p_campaign);
  if t.home_table = 'horsegpt.animals' then
    perform horsegpt._animal_do_transfer(t.home_key::uuid, p_member, current_date, 'claim:' || v_id);
    update horsegpt.animals set claim_status = 'claimed' where id::text = t.home_key;
  elsif t.home_table = 'horsegpt.profiles' then
    perform set_config('horsegpt.allow_page_admin', 'on', true);
    perform set_config('horsegpt.change_reason', 'claim approved', true);
    update horsegpt.profiles set owner_id = p_member, claim_status = 'claimed' where id::text = t.home_key;
    perform set_config('horsegpt.change_reason', '', true);
    perform set_config('horsegpt.allow_page_admin', 'off', true);
  elsif t.home_table = 'horsegpt.horsepages_listings' then
    update horsegpt.horsepages_listings set owner_id = p_member, claim_status = 'claimed' where id::text = t.home_key;
  end if;
  update ident.things set claim_status = 'claimed', owner_user_id = p_member where thing_uuid = p_thing;
  return v_id;
end $$;

-- Puts a claim on the list for staff, once for each page, and only so many a day.
create or replace function horsegpt.link_claim_ask(p_member uuid, p_thing uuid, p_inviter uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.account_active(p_member) then
    raise exception 'HG_NOT_MEMBER: Only an active member can claim a page' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('link_claims:' || p_member::text, 0));
  if exists (select 1 from horsegpt.link_claims c where c.thing_uuid = p_thing and c.claimant = p_member and c.status = 'pending') then return; end if;
  if (select count(*) from horsegpt.link_claims c where c.claimant = p_member and c.created_at > now() - interval '1 day'
        -- One a staff link gave at once took nobody's time, so it doesn't count.
        and not (c.status = 'approved' and c.decided_by is null))
     >= horsegpt.setting_int('link_claims_per_day', 5) then
    raise exception 'HG_LINK_CLAIMS_FULL: You have sent all your claims for today. Try again tomorrow.' using errcode = '42501';
  end if;
  insert into horsegpt.link_claims (thing_uuid, claimant, invited_by) values (p_thing, p_member, p_inviter);
end $$;

-- Returns the claim when the page is theirs now, or nothing when staff will check it.
create or replace function horsegpt.lane1_claim_bridge(p_entity uuid, p_inviter uuid, p_intent text, p_campaign text, p_token text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_thing uuid; v_link record; v_match boolean; v_minor boolean; v_mine uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.account_active(v_uid) then
    raise exception 'HG_NOT_MEMBER: Only an active member can claim a page' using errcode = '42501';
  end if;
  v_thing := horsegpt.graph_resolve_uuid(p_entity);
  select b.id into v_mine from horsegpt.profile_claim_binds b join ident.things t on t.thing_uuid = b.target_entity_uuid
   where b.member_id = v_uid and b.target_entity_uuid = v_thing and t.owner_user_id = v_uid;
  if v_mine is not null then return v_mine; end if;
  if not horsegpt.claimable_page(v_thing) then
    raise exception 'HG_CLAIM_CLOSED: This page is not open to claim' using errcode = '42501';
  end if;
  if exists (
    select 1 from ident.things t join horsegpt.animals a on a.id::text = t.home_key
     where t.thing_uuid = v_thing and t.home_table = 'horsegpt.animals' and a.sex = 'stallion'
  ) then
    raise exception 'Stallion claims go to the admin review queue' using errcode = '42501';
  end if;
  select * into v_link from horsegpt.page_link(p_token, v_thing);
  select exists (
    select 1 from ident.things t
     where t.thing_uuid = v_thing and t.home_table = 'horsegpt.animals'
       and horsegpt.lane1_horse_score(t.home_key::uuid) >= horsegpt.setting_int('match_auto_link_min', 95)
  ) into v_match;
  select t.is_minor into v_minor from ident.things t where t.thing_uuid = v_thing;
  if v_match or (coalesce(v_link.by_staff, false) and not v_minor) then
    return horsegpt.link_claim_give(v_uid, v_thing, v_link.inviter, v_link.intent, v_link.campaign);
  end if;
  if v_link.by_staff is null then
    raise exception 'HG_CLAIM_LINK: This link can''t claim this page. Ask the person who sent it for a new one.' using errcode = '42501';
  end if;
  perform horsegpt.link_claim_ask(v_uid, v_thing, v_link.inviter);
  return null;
end $$;

create or replace function horsegpt.graph_claim_invite(p_entity uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text; v_hours integer;
begin
  if (select auth.uid()) is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.claimable_page(horsegpt.graph_resolve_uuid(p_entity)) then
    raise exception 'HG_CLAIM_CLOSED: This page is not open to claim' using errcode = '42501';
  end if;
  v_hours := horsegpt.setting_int('graph_claim_invite_hours', 72);
  v_token := replace(gen_random_uuid()::text, '-', '');
  insert into horsegpt.smart_links (token_hash, inviter_yalls_id, target_entity_uuid, intent, expires_at)
  values (
    encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
    (select auth.uid()), p_entity, 'friend_invite', now() + make_interval(hours => v_hours)
  );
  return v_token;
end $$;

-- Reads a link without counting it. Only the functions below call it, after counting the opening once.
create or replace function horsegpt.read_smart_link(p_token text)
returns table (inviter_yalls_id uuid, target_entity_uuid uuid, intent text, campaign_tag text, status text)
language plpgsql stable security definer set search_path = '' as $$
declare v_row horsegpt.smart_links%rowtype; v_status text := 'ok';
begin
  select * into v_row from horsegpt.smart_links s where s.token_hash = encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex');
  if not found then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
    return;
  end if;
  if v_row.expires_at <= now() or (v_row.intent = 'business_lead' and v_row.lead_hold_expires_at <= now()) then v_status := 'expired';
  elsif v_row.intent = 'first_wave' and horsegpt.setting_int('wave_rollout_throttle', 100) <= 0 then v_status := 'throttled';
  end if;
  return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, v_status;
end $$;

-- True while this person is under a link limit. A signed-in member is counted alone. The app's server asks for everybody,
-- so counting by its address would shut every member out together.
create or replace function horsegpt.smart_link_rate_ok(p_route text)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_max integer; v_window integer;
begin
  select r.max_hits, r.window_seconds into v_max, v_window
    from horsegpt.rate_limit_rules r where r.route_key = p_route and r.status = 'active';
  return v_max is null or horsegpt_lockbox.rate_ok(
    p_route, coalesce((select auth.uid())::text, horsegpt_lockbox.client_ip(), 'unknown'), v_max, make_interval(secs => v_window));
end $$;

-- Opening a link counts against the open limit, which writes a row. The app runs a function marked stable without the right to write,
-- so every claim link failed. These are marked for what they do.
create or replace function horsegpt.resolve_smart_link(p_token text)
returns table (inviter_yalls_id uuid, target_entity_uuid uuid, intent text, campaign_tag text, status text)
language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_token is null or btrim(p_token) = '' then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
  elsif not horsegpt.smart_link_rate_ok('smart_link_open') then
    return query select null::uuid, null::uuid, null::text, null::text, 'rate_limited';
  else
    return query select * from horsegpt.read_smart_link(p_token);
  end if;
end $$;

create or replace function horsegpt.smart_link_hint(p_token text, p_invite_code text, p_kind text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_status text;
begin
  select l.status into v_status from horsegpt.read_smart_link(p_token) l;
  if v_status is distinct from 'ok' or not horsegpt.smart_link_rate_ok('smart_link_hint') then return null; end if;
  if p_kind = 'phone' then return horsegpt.invite_phone_hint(p_invite_code); end if;
  if p_kind = 'email' then return horsegpt.invite_email_hint(p_invite_code); end if;
  return null;
end $$;

-- What a live link is for, so the person sees what they are claiming: still open, theirs already, or closed, or busy when they
-- opened too many. Private and children's pages stay unnamed. One call is one opening.
create or replace function horsegpt.claim_link_page(p_token text)
returns table (page_name text, state text, page_id uuid) language plpgsql volatile security definer set search_path = '' as $$
declare v_link record; v_uid uuid := (select auth.uid());
begin
  select * into v_link from horsegpt.resolve_smart_link(p_token);
  if v_link.status = 'rate_limited' then
    return query select null::text, 'busy', null::uuid;
  elsif v_link.status = 'ok' then
    return query
    select case when not t.is_minor and t.visibility in ('public', 'members') then coalesce(t.label, l.title) end,
           case when t.owner_user_id = v_uid then 'mine'
                when horsegpt.claimable_page(t.thing_uuid) and exists (select 1 from horsegpt.page_link(p_token, t.thing_uuid)) then 'open'
                else 'closed' end,
           t.thing_uuid
      from ident.things t
      left join horsegpt.horsepages_listings l on t.home_table = 'horsegpt.horsepages_listings' and l.id::text = t.home_key
     where t.thing_uuid = horsegpt.graph_resolve_uuid(v_link.target_entity_uuid);
  end if;
end $$;

create or replace function horsegpt.admin_link_claims(p_status text default 'pending')
returns table (id uuid, page_name text, page_type text, claimant_name text, member_no bigint, invited_by_name text, status text, decision_note text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select c.id, coalesce(t.label, l.title, 'Page without a name'), t.entity_type, a.first_name || ' ' || a.last_name, a.member_no::bigint,
         i.first_name || ' ' || i.last_name, c.status, c.decision_note, c.created_at
    from horsegpt.link_claims c
    join ident.things t on t.thing_uuid = c.thing_uuid
    left join horsegpt.horsepages_listings l on t.home_table = 'horsegpt.horsepages_listings' and l.id::text = t.home_key
    left join horsegpt.accounts a on a.user_id = c.claimant
    left join horsegpt.accounts i on i.user_id = c.invited_by
   where p_status = 'all' or c.status = p_status
   -- Waiting ones oldest first, so deciding them brings up the rest.
   order by case when p_status = 'pending' then c.created_at end, c.created_at desc
   limit horsegpt.setting_int('graph_page_size', 20);
end $$;

create or replace function horsegpt.admin_decide_link_claim(p_claim uuid, p_approve boolean, p_note text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c horsegpt.link_claims%rowtype; v_me uuid := (select auth.uid()); v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  -- Two staff deciding two claims on one page go one after the other.
  perform pg_advisory_xact_lock(hashtextextended('link_claim_page:' || l.thing_uuid::text, 0)) from horsegpt.link_claims l where l.id = p_claim;
  select * into c from horsegpt.link_claims where id = p_claim for update;
  if not found or c.status <> 'pending' then raise exception 'HG_NOT_OPEN: this claim is already decided' using errcode = '22023'; end if;
  if c.claimant = v_me then raise exception 'HG_OWN_CLAIM: Another admin has to decide your own claim' using errcode = '42501'; end if;
  if p_approve and exists (select 1 from horsegpt.profile_claim_binds b where b.member_id = c.claimant and b.target_entity_uuid <> c.thing_uuid) then
    raise exception 'HG_HAS_PAGE: This member already claimed another page' using errcode = '22023';
  end if;
  if p_approve then
    perform horsegpt.link_claim_give(c.claimant, c.thing_uuid, c.invited_by, 'friend_invite', null);
    update horsegpt.link_claims set status = 'rejected', decided_by = v_me, decided_at = now(), decision_note = 'Another claim on this page was approved'
     where thing_uuid = c.thing_uuid and status = 'pending' and id <> c.id;
  end if;
  update horsegpt.link_claims set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = v_me, decided_at = now(), decision_note = v_note where id = c.id;
  perform horsegpt.notify(c.claimant, 'account', case when p_approve then 'claim_approved' else 'claim_rejected' end,
    case when p_approve then 'Your page claim was approved' else 'Your page claim was not approved' end, v_note, null, v_me, 'link_claim', c.id);
end $$;

-- Staff can finish a claim for the member who asked. Nobody can call it directly any more; only the claim functions do.
create or replace function horsegpt.promote_ident_to_yalls_id(
  p_member_id uuid, p_entity_uuid uuid, p_inviter uuid, p_phone_hash text, p_device_hash text,
  p_card_fingerprint text, p_household_key text, p_intent text, p_campaign_tag text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_existing horsegpt.profile_claim_binds%rowtype; v_id uuid; v_touch text; v_days integer;
begin
  if (select auth.uid()) is null or ((select auth.uid()) <> p_member_id and not horsegpt.is_admin()) then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if p_entity_uuid is null then
    raise exception 'Matched record is required' using errcode = '22023';
  end if;
  if p_inviter is not null and horsegpt.self_referral_blocked(
    p_inviter, p_phone_hash, p_device_hash, p_card_fingerprint, p_household_key
  ) then
    raise exception 'Self-referral blocked' using errcode = '42501';
  end if;
  select * into v_existing from horsegpt.profile_claim_binds b
   where b.member_id = p_member_id or b.target_entity_uuid = p_entity_uuid
   limit 1;
  if found then
    if v_existing.member_id = p_member_id and v_existing.target_entity_uuid = p_entity_uuid then
      return v_existing.id;
    end if;
    raise exception 'Profile already bound' using errcode = '23505';
  end if;
  insert into horsegpt.profile_claim_binds (member_id, target_entity_uuid, inviter_yalls_id, intent, campaign_tag)
  values (p_member_id, p_entity_uuid, p_inviter, p_intent, p_campaign_tag)
  returning id into v_id;
  insert into horsegpt.self_referral_guards (member_id, phone_hash, device_hash, card_fingerprint, household_key)
  values (p_member_id, p_phone_hash, p_device_hash, p_card_fingerprint, p_household_key);
  select s.value #>> '{}' into v_touch from horsegpt.system_settings s where s.key = 'attribution_first_or_last';
  v_days := horsegpt.setting_int('attribution_window_days', 30);
  insert into horsegpt.outbound_events (kind, dedupe_key, payload, occurred_at)
  values (
    'joined',
    'claim-' || p_member_id::text || '-' || p_entity_uuid::text,
    jsonb_build_object(
      'event', 'member.profile_claimed',
      'member_id', p_member_id,
      'target_entity_uuid', p_entity_uuid,
      'inviter_yalls_id', p_inviter,
      'intent', p_intent,
      'campaign_tag', p_campaign_tag,
      'attribution', coalesce(v_touch, 'first'),
      'attribution_window_days', v_days,
      'flows', jsonb_build_array(
        'affiliates', 'yalls_cash_shell', 'app_graph_hydration',
        'auto_join_circles', 'follow_to_crm', 'proactive_ai'
      )
    ),
    now()
  )
  on conflict (dedupe_key) do nothing;
  return v_id;
end 
$$;
revoke all on function horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function horsegpt.claimable_page(uuid) from public, anon, authenticated;
revoke all on function horsegpt.page_link(text, uuid) from public, anon, authenticated;
revoke all on function horsegpt.read_smart_link(text) from public, anon, authenticated;
revoke all on function horsegpt.smart_link_rate_ok(text) from public, anon, authenticated;
revoke all on function horsegpt.link_claim_ask(uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function horsegpt.link_claim_give(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function horsegpt.lane1_token_matches(text, uuid) from public, anon, authenticated;
revoke all on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text) from public, anon;
revoke all on function horsegpt.graph_claim_invite(uuid) from public, anon;
revoke all on function horsegpt.claim_link_page(text) from public, anon;
grant execute on function horsegpt.claim_link_page(text) to authenticated;
revoke all on function horsegpt.admin_link_claims(text) from public, anon;
revoke all on function horsegpt.admin_decide_link_claim(uuid, boolean, text) from public, anon;
grant execute on function horsegpt.lane1_claim_bridge(uuid, uuid, text, text, text), horsegpt.graph_claim_invite(uuid),
  horsegpt.admin_link_claims(text), horsegpt.admin_decide_link_claim(uuid, boolean, text) to authenticated;

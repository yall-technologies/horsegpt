-- Day-1 Layer 8C: smart links, profile claim bridge, match veto, coverage, review queue.
-- Undo: supabase/undo/UNDO_20261220181100_horsegpt_day1_layer8c.sql
-- Profile binds stay in horsegpt so this file never names a protected schema.

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('match_auto_link_min', '95'::jsonb, false, true, 'Match score at or above this links without a member review.', 'integer', 1, 100, null, false, 'Auto-link minimum', 'Matching', 'score'),
  ('max_horse_competition_age', '30'::jsonb, false, true, 'Oldest horse age accepted for a competition match.', 'integer', 1, 40, null, false, 'Max competition age', 'Matching', 'years'),
  ('attribution_first_or_last', '"first"'::jsonb, false, true, 'Whether the first or last smart-link touch wins attribution.', 'text', null, null, 8, false, 'Attribution touch', 'Invites', null),
  ('attribution_window_days', '30'::jsonb, false, true, 'Days a smart-link touch stays eligible for attribution.', 'integer', 1, 365, null, false, 'Attribution window', 'Invites', 'days'),
  ('business_lead_hold_days', '14'::jsonb, false, true, 'Days a business-lead smart link holds the lead.', 'integer', 1, 90, null, false, 'Business lead hold', 'Invites', 'days'),
  ('member_confirm_window_hours', '72'::jsonb, false, true, 'Hours a member has to confirm a match suggestion.', 'integer', 1, 168, null, false, 'Member confirm window', 'Matching', 'hours'),
  ('answer_reward_ai_credits', '1'::jsonb, false, true, 'AI credits granted when a member answers a match question.', 'integer', 0, 100, null, false, 'Answer reward credits', 'AI', 'credits'),
  ('wave_rollout_throttle', '100'::jsonb, false, true, 'Percent of first-wave smart links allowed through.', 'integer', 0, 100, null, false, 'Wave rollout throttle', 'Invites', 'pct')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'core', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit,
       coalesce(s.label, s.key), s.description, 'low'
  from horsegpt.system_settings s
 where s.key in (
   'match_auto_link_min','max_horse_competition_age','attribution_first_or_last','attribution_window_days',
   'business_lead_hold_days','member_confirm_window_hours','answer_reward_ai_credits','wave_rollout_throttle'
 )
on conflict (key) do nothing;

insert into horsegpt.rate_limit_rules (route_key, window_seconds, max_hits, per_ip, per_phone_prefix, per_invite_code)
values ('smart_link_open', 600, 30, true, false, true), ('smart_link_hint', 600, 20, true, false, true)
on conflict (route_key) do nothing;

create table if not exists horsegpt.smart_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  inviter_yalls_id uuid,
  target_entity_uuid uuid,
  intent text not null check (intent in ('first_wave', 'friend_invite', 'business_lead')),
  campaign_tag text,
  lead_hold_expires_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_smart_links_inviter on horsegpt.smart_links (inviter_yalls_id);
create index if not exists idx_smart_links_target on horsegpt.smart_links (target_entity_uuid);
create index if not exists idx_smart_links_expires on horsegpt.smart_links (expires_at);
alter table horsegpt.smart_links enable row level security;
alter table horsegpt.smart_links force row level security;
create policy smart_links_admin on horsegpt.smart_links
  for select to authenticated using (horsegpt.is_admin() or inviter_yalls_id = (select auth.uid()));
revoke all on horsegpt.smart_links from public, anon, authenticated;
grant select on horsegpt.smart_links to authenticated;

create table if not exists horsegpt.member_match_suggestions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  target_entity_uuid uuid not null,
  confidence_score integer not null default 0,
  status text not null default 'suggested' check (status in ('suggested', 'confirmed', 'rejected', 'escalated')),
  member_window_expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_member_match_suggestions_member on horsegpt.member_match_suggestions (member_id, status);
create index if not exists idx_member_match_suggestions_window on horsegpt.member_match_suggestions (member_window_expires_at);
alter table horsegpt.member_match_suggestions enable row level security;
alter table horsegpt.member_match_suggestions force row level security;
create policy member_match_suggestions_own on horsegpt.member_match_suggestions
  for select to authenticated using (horsegpt.is_admin() or member_id = (select auth.uid()));
revoke all on horsegpt.member_match_suggestions from public, anon, authenticated;
grant select on horsegpt.member_match_suggestions to authenticated;

create table if not exists horsegpt.self_referral_guards (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  phone_hash text,
  device_hash text,
  card_fingerprint text,
  household_key text,
  created_at timestamptz not null default now()
);
create index if not exists idx_self_referral_guards_member on horsegpt.self_referral_guards (member_id);
create index if not exists idx_self_referral_guards_phone on horsegpt.self_referral_guards (phone_hash);
create index if not exists idx_self_referral_guards_device on horsegpt.self_referral_guards (device_hash);
create index if not exists idx_self_referral_guards_card on horsegpt.self_referral_guards (card_fingerprint);
alter table horsegpt.self_referral_guards enable row level security;
alter table horsegpt.self_referral_guards force row level security;
create policy self_referral_guards_own on horsegpt.self_referral_guards
  for select to authenticated using (horsegpt.is_admin() or member_id = (select auth.uid()));
revoke all on horsegpt.self_referral_guards from public, anon, authenticated;
grant select on horsegpt.self_referral_guards to authenticated;

create table if not exists horsegpt.profile_claim_binds (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null unique,
  target_entity_uuid uuid not null unique,
  inviter_yalls_id uuid,
  intent text,
  campaign_tag text,
  claimed_at timestamptz not null default now()
);
create index if not exists idx_profile_claim_binds_inviter on horsegpt.profile_claim_binds (inviter_yalls_id);
alter table horsegpt.profile_claim_binds enable row level security;
alter table horsegpt.profile_claim_binds force row level security;
create policy profile_claim_binds_own on horsegpt.profile_claim_binds
  for select to authenticated using (horsegpt.is_admin() or member_id = (select auth.uid()));
revoke all on horsegpt.profile_claim_binds from public, anon, authenticated;
grant select on horsegpt.profile_claim_binds to authenticated;

create table if not exists horsegpt.match_coverage_register (
  id uuid primary key default gen_random_uuid(),
  association_key text not null,
  season_key text not null,
  coverage_status text not null default 'open' check (coverage_status in ('open', 'partial', 'closed')),
  covered_through date,
  created_at timestamptz not null default now(),
  unique (association_key, season_key)
);
create index if not exists idx_match_coverage_register_status on horsegpt.match_coverage_register (coverage_status);
alter table horsegpt.match_coverage_register enable row level security;
alter table horsegpt.match_coverage_register force row level security;
create policy match_coverage_register_read on horsegpt.match_coverage_register
  for select to authenticated using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on horsegpt.match_coverage_register from public, anon, authenticated;
grant select on horsegpt.match_coverage_register to authenticated;

create table if not exists horsegpt.townless_name_bucket (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  name_key text not null,
  hold_reason text not null default 'name_only',
  status text not null default 'holding' check (status in ('holding', 'matched', 'released')),
  created_at timestamptz not null default now()
);
create index if not exists idx_townless_name_bucket_key on horsegpt.townless_name_bucket (name_key, status);
alter table horsegpt.townless_name_bucket enable row level security;
alter table horsegpt.townless_name_bucket force row level security;
create policy townless_name_bucket_admin on horsegpt.townless_name_bucket
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.townless_name_bucket from public, anon, authenticated;
grant select on horsegpt.townless_name_bucket to authenticated;

create table if not exists horsegpt.match_review_queue (
  id uuid primary key default gen_random_uuid(),
  review_kind text not null check (review_kind in ('key_conflict', 'member_window', 'maybe_same')),
  subject_uuid uuid,
  detail text,
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_match_review_queue_status on horsegpt.match_review_queue (status, created_at desc);
create index if not exists idx_match_review_queue_subject on horsegpt.match_review_queue (subject_uuid);
alter table horsegpt.match_review_queue enable row level security;
alter table horsegpt.match_review_queue force row level security;
create policy match_review_queue_admin on horsegpt.match_review_queue
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.match_review_queue from public, anon, authenticated;
grant select on horsegpt.match_review_queue to authenticated;

create or replace function horsegpt.setting_int(p_key text, p_fallback integer)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select (s.value #>> '{}')::integer from horsegpt.system_settings s where s.key = p_key), p_fallback);
$$;

create or replace function horsegpt.member_suggestion_window()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_hours integer;
begin
  v_hours := horsegpt.setting_int('member_confirm_window_hours', 72);
  if new.member_window_expires_at is null then
    new.member_window_expires_at := now() + make_interval(hours => v_hours);
  end if;
  return new;
end $$;
create trigger member_suggestion_window
  before insert on horsegpt.member_match_suggestions
  for each row execute function horsegpt.member_suggestion_window();

create or replace function horsegpt.self_referral_blocked(
  p_inviter uuid, p_phone_hash text, p_device_hash text, p_card_fingerprint text, p_household_key text
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_hit horsegpt.self_referral_guards%rowtype;
begin
  select * into v_hit from horsegpt.self_referral_guards g
   where g.member_id = p_inviter
     and (
       (p_phone_hash is not null and g.phone_hash = p_phone_hash)
       or (p_device_hash is not null and g.device_hash = p_device_hash)
       or (p_card_fingerprint is not null and g.card_fingerprint = p_card_fingerprint)
     )
   limit 1;
  if not found then return false; end if;
  -- Same household or barn may join on a separate phone.
  if p_household_key is not null and v_hit.household_key = p_household_key
     and p_phone_hash is not null and v_hit.phone_hash is distinct from p_phone_hash then
    return false;
  end if;
  return true;
end $$;

create or replace function horsegpt.match_record_veto(
  p_foal_year integer, p_other_foal_year integer,
  p_sire text, p_other_sire text, p_dam text, p_other_dam text,
  p_reg text, p_other_reg text, p_age integer
) returns text language plpgsql stable security definer set search_path = '' as $$
declare v_max integer;
begin
  v_max := horsegpt.setting_int('max_horse_competition_age', 30);
  if p_age is not null and p_age > v_max then return 'impossible_age_span'; end if;
  if p_foal_year is not null and p_other_foal_year is not null and p_foal_year <> p_other_foal_year then
    return 'impossible_age_span';
  end if;
  if nullif(btrim(p_sire), '') is not null and nullif(btrim(p_other_sire), '') is not null
     and lower(btrim(p_sire)) <> lower(btrim(p_other_sire)) then
    return 'conflicting_sire';
  end if;
  if nullif(btrim(p_dam), '') is not null and nullif(btrim(p_other_dam), '') is not null
     and lower(btrim(p_dam)) <> lower(btrim(p_other_dam)) then
    return 'conflicting_dam';
  end if;
  if nullif(btrim(p_reg), '') is not null and nullif(btrim(p_other_reg), '') is not null
     and lower(btrim(p_reg)) <> lower(btrim(p_other_reg)) then
    return 'conflicting_reg';
  end if;
  return null;
end $$;

create or replace function horsegpt.resolve_smart_link(p_token text)
returns table (
  inviter_yalls_id uuid, target_entity_uuid uuid, intent text, campaign_tag text, status text
) language plpgsql stable security definer set search_path = '' as $$
declare
  v_hash text;
  v_row horsegpt.smart_links%rowtype;
  v_throttle integer;
  v_max integer;
  v_window integer;
begin
  if p_token is null or btrim(p_token) = '' then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
    return;
  end if;
  select r.max_hits, r.window_seconds into v_max, v_window
    from horsegpt.rate_limit_rules r where r.route_key = 'smart_link_open' and r.status = 'active';
  if v_max is not null and not horsegpt_lockbox.rate_ok(
    'smart_link_open', coalesce(horsegpt_lockbox.client_ip(), 'unknown'), v_max, make_interval(secs => v_window)
  ) then
    return query select null::uuid, null::uuid, null::text, null::text, 'rate_limited';
    return;
  end if;
  v_hash := encode(sha256(convert_to(btrim(p_token), 'UTF8')), 'hex');
  select * into v_row from horsegpt.smart_links s where s.token_hash = v_hash;
  if not found then
    return query select null::uuid, null::uuid, null::text, null::text, 'unknown';
    return;
  end if;
  if v_row.expires_at <= now() then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'expired';
    return;
  end if;
  if v_row.intent = 'business_lead' and v_row.lead_hold_expires_at is not null and v_row.lead_hold_expires_at <= now() then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'expired';
    return;
  end if;
  v_throttle := horsegpt.setting_int('wave_rollout_throttle', 100);
  if v_row.intent = 'first_wave' and v_throttle <= 0 then
    return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'throttled';
    return;
  end if;
  return query select v_row.inviter_yalls_id, v_row.target_entity_uuid, v_row.intent, v_row.campaign_tag, 'ok';
end $$;

create or replace function horsegpt.smart_link_hint(p_token text, p_invite_code text, p_kind text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_status text; v_max integer; v_window integer;
begin
  select status into v_status from horsegpt.resolve_smart_link(p_token);
  if v_status is distinct from 'ok' then return null; end if;
  select r.max_hits, r.window_seconds into v_max, v_window
    from horsegpt.rate_limit_rules r where r.route_key = 'smart_link_hint' and r.status = 'active';
  if v_max is not null and not horsegpt_lockbox.rate_ok(
    'smart_link_hint', coalesce(horsegpt_lockbox.client_ip(), 'unknown'), v_max, make_interval(secs => v_window)
  ) then
    return null;
  end if;
  if p_kind = 'phone' then return horsegpt.invite_phone_hint(p_invite_code); end if;
  if p_kind = 'email' then return horsegpt.invite_email_hint(p_invite_code); end if;
  return null;
end $$;

create or replace function horsegpt.promote_ident_to_yalls_id(
  p_member_id uuid, p_entity_uuid uuid, p_inviter uuid,
  p_phone_hash text, p_device_hash text, p_card_fingerprint text, p_household_key text,
  p_intent text, p_campaign_tag text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_existing horsegpt.profile_claim_binds%rowtype; v_id uuid; v_touch text; v_days integer;
begin
  if (select auth.uid()) is null or (select auth.uid()) <> p_member_id then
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
end $$;

revoke all on function horsegpt.setting_int(text, integer) from public, anon, authenticated;
revoke all on function horsegpt.member_suggestion_window() from public, anon, authenticated;
revoke all on function horsegpt.self_referral_blocked(uuid, text, text, text, text) from public, anon;
revoke all on function horsegpt.match_record_veto(integer, integer, text, text, text, text, text, text, integer) from public, anon;
revoke all on function horsegpt.resolve_smart_link(text) from public;
revoke all on function horsegpt.smart_link_hint(text, text, text) from public;
revoke all on function horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text) from public, anon;
grant execute on function horsegpt.self_referral_blocked(uuid, text, text, text, text) to authenticated;
grant execute on function horsegpt.match_record_veto(integer, integer, text, text, text, text, text, text, integer) to authenticated;
grant execute on function horsegpt.resolve_smart_link(text) to anon, authenticated;
grant execute on function horsegpt.smart_link_hint(text, text, text) to anon, authenticated;
grant execute on function horsegpt.promote_ident_to_yalls_id(uuid, uuid, uuid, text, text, text, text, text, text) to authenticated;

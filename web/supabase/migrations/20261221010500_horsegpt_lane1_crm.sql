-- Lane 1 Follow-to-CRM, compliance lock, export tokens. Additive.
-- Undo: supabase/undo/UNDO_20261221010500_horsegpt_lane1_crm.sql

create table if not exists horsegpt.crm_follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null,
  target_uuid uuid not null,
  target_kind text not null check (target_kind in ('person', 'group', 'business', 'horse')),
  owner_crm_id uuid,
  follow_state text not null default 'follow_only'
    check (follow_state in ('follow_and_subscribe', 'follow_only', 'unfollowed')),
  created_at timestamptz not null default now(),
  unique (follower_id, target_uuid)
);
create index if not exists idx_crm_follows_follower on horsegpt.crm_follows (follower_id, follow_state);
create index if not exists idx_crm_follows_target on horsegpt.crm_follows (target_uuid, target_kind);
create index if not exists idx_crm_follows_owner on horsegpt.crm_follows (owner_crm_id);
alter table horsegpt.crm_follows enable row level security;
alter table horsegpt.crm_follows force row level security;
drop policy if exists crm_follows_party on horsegpt.crm_follows;
create policy crm_follows_party on horsegpt.crm_follows
  for select to authenticated
  using (follower_id = (select auth.uid()) or owner_crm_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.crm_follows from public, anon, authenticated;
grant select on horsegpt.crm_follows to authenticated;

create table if not exists horsegpt_lockbox.crm_contact_consents (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  business_id uuid not null,
  consent_version text not null,
  ip_hash text not null,
  tcpa_ok boolean not null default false,
  canspam_ok boolean not null default false,
  opt_out_ok boolean not null default false,
  no_resell_ok boolean not null default false,
  logged_at timestamptz not null default now()
);
create index if not exists idx_crm_contact_consents_member on horsegpt_lockbox.crm_contact_consents (member_id, business_id);
alter table horsegpt_lockbox.crm_contact_consents enable row level security;
alter table horsegpt_lockbox.crm_contact_consents force row level security;
drop policy if exists crm_contact_consents_none on horsegpt_lockbox.crm_contact_consents;
create policy crm_contact_consents_none on horsegpt_lockbox.crm_contact_consents
  for select to authenticated using (false);
revoke all on horsegpt_lockbox.crm_contact_consents from public, anon, authenticated;

create table if not exists horsegpt.crm_export_tokens (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  issued_to uuid not null,
  token_hash text not null unique,
  dpa_consent_at timestamptz not null,
  used_at timestamptz,
  expires_at timestamptz not null,
  canary_mark text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_crm_export_tokens_business on horsegpt.crm_export_tokens (business_id, issued_to);
alter table horsegpt.crm_export_tokens enable row level security;
alter table horsegpt.crm_export_tokens force row level security;
drop policy if exists crm_export_tokens_own on horsegpt.crm_export_tokens;
create policy crm_export_tokens_own on horsegpt.crm_export_tokens
  for select to authenticated
  using (issued_to = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.crm_export_tokens from public, anon, authenticated;
grant select on horsegpt.crm_export_tokens to authenticated;

create table if not exists horsegpt.crm_who_has_me (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  business_id uuid not null,
  opted_out boolean not null default false,
  created_at timestamptz not null default now(),
  unique (member_id, business_id)
);
create index if not exists idx_crm_who_has_me_member on horsegpt.crm_who_has_me (member_id, opted_out);
alter table horsegpt.crm_who_has_me enable row level security;
alter table horsegpt.crm_who_has_me force row level security;
drop policy if exists crm_who_has_me_own on horsegpt.crm_who_has_me;
create policy crm_who_has_me_own on horsegpt.crm_who_has_me
  for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.crm_who_has_me from public, anon, authenticated;
grant select on horsegpt.crm_who_has_me to authenticated;

create or replace function horsegpt.lane1_follow_entity(
  p_target uuid, p_kind text, p_owner uuid, p_subscribe boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_limit integer; v_count integer;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  v_limit := horsegpt.setting_int('follow_daily_limit', 200);
  select count(*) into v_count from horsegpt.crm_follows f
   where f.follower_id = v_uid and f.created_at >= now() - interval '1 day';
  if v_count >= v_limit then raise exception 'Follow limit reached' using errcode = '54000'; end if;
  insert into horsegpt.crm_follows (follower_id, target_uuid, target_kind, owner_crm_id, follow_state)
  values (
    v_uid, horsegpt.graph_resolve_uuid(p_target), p_kind, p_owner,
    case when p_subscribe then 'follow_and_subscribe' else 'follow_only' end
  )
  on conflict (follower_id, target_uuid) do update
    set follow_state = excluded.follow_state
  returning id into v_id;
  insert into core.sharing_ledger (grantor_uuid, grantee_uuid, subject_uuid, scope, status)
  values (v_uid, coalesce(p_owner, p_target), p_target, 'team', 'active');
  return v_id;
end $$;

create or replace function horsegpt.lane1_log_contact_consent(
  p_business uuid, p_version text, p_ip_hash text,
  p_tcpa boolean, p_canspam boolean, p_opt_out boolean, p_no_resell boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := (select auth.uid()); v_id uuid;
begin
  if v_uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_ip_hash is null or p_ip_hash in ('', 'local') or char_length(p_ip_hash) < 32 then
    raise exception 'Consent needs a hashed request address' using errcode = '22023';
  end if;
  insert into horsegpt_lockbox.crm_contact_consents (
    member_id, business_id, consent_version, ip_hash, tcpa_ok, canspam_ok, opt_out_ok, no_resell_ok
  ) values (v_uid, p_business, p_version, p_ip_hash, p_tcpa, p_canspam, p_opt_out, p_no_resell)
  returning id into v_id;
  return v_id;
end $$;

create or replace function horsegpt.lane1_crm_contact_allowed(p_member uuid, p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt_lockbox.crm_contact_consents c
     where c.member_id = p_member and c.business_id = p_business
       and c.tcpa_ok and c.canspam_ok and c.opt_out_ok and c.no_resell_ok
  );
$$;

create or replace function horsegpt.crm_audience_contact(p_subscription uuid)
returns table(email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare v_user uuid; v_business uuid;
begin
  select s.user_id, s.business_id into v_user, v_business
    from horsegpt.crm_subscriptions s where s.id = p_subscription;
  if v_user is null then return; end if;
  if not horsegpt.lane1_crm_contact_allowed(v_user, v_business) then
    return query select null::text, null::text;
    return;
  end if;
  if not (horsegpt.is_admin() or exists (
    select 1 from horsegpt.business_team_roles r
     where r.user_id = (select auth.uid()) and r.business_id = v_business and r.status = 'active'
  )) then
    raise exception 'Only a business team member can read CRM contact' using errcode = '42501';
  end if;
  return query select u.email::text, u.phone::text from auth.users u where u.id = v_user;
end $$;

create or replace function horsegpt.lane1_broadcast_open(p_business uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_hour integer; v_start integer; v_end integer; v_cap integer; v_sent integer;
begin
  v_hour := extract(hour from now())::integer;
  v_start := 21;
  v_end := 8;
  v_cap := horsegpt.setting_int('follow_daily_limit', 200);
  if v_start > v_end then
    if v_hour >= v_start or v_hour < v_end then return false; end if;
  elsif v_hour >= v_start and v_hour < v_end then
    return false;
  end if;
  select count(*) into v_sent from horsegpt.crm_broadcasts b
   where b.business_id = p_business and b.created_at >= now() - interval '1 day';
  return v_sent < v_cap;
end $$;

revoke all on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) from public, anon;
revoke all on function horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean) from public, anon;
revoke all on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) from public, anon;
revoke all on function horsegpt.lane1_broadcast_open(uuid) from public, anon;
grant execute on function horsegpt.lane1_follow_entity(uuid, text, uuid, boolean) to authenticated;
grant execute on function horsegpt.lane1_log_contact_consent(uuid, text, text, boolean, boolean, boolean, boolean) to authenticated;
grant execute on function horsegpt.lane1_crm_contact_allowed(uuid, uuid) to authenticated;
grant execute on function horsegpt.lane1_broadcast_open(uuid) to authenticated;

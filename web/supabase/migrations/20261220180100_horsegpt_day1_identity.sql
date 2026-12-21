-- Day-1 identity spine: locked username, SMS consent, waitlist, parent handoff, reusable /join/@username.
-- Additive. Undo: supabase/undo/UNDO_20261220180100_horsegpt_day1_identity.sql

alter table horsegpt.accounts add column if not exists username text;
alter table horsegpt.accounts add column if not exists sms_transactional_consent_at timestamptz;
alter table horsegpt.accounts add column if not exists sms_marketing_consent_at timestamptz;
alter table horsegpt.accounts add column if not exists sms_consent_ip_hash text;
alter table horsegpt.accounts add column if not exists sms_consent_version text;
alter table horsegpt.accounts add column if not exists passkey_enrolled boolean not null default false;
alter table horsegpt.accounts add column if not exists crm_global_opt_out boolean not null default false;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'accounts_username_shape') then
    alter table horsegpt.accounts add constraint accounts_username_shape
      check (username is null or username ~ '^[a-z0-9_]{3,24}$');
  end if;
end $$;

create unique index if not exists accounts_username_uidx
  on horsegpt.accounts (username) where username is not null;

create or replace function horsegpt.accounts_username_immutable()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.username is not null and new.username is distinct from old.username and not horsegpt.is_admin() then
    raise exception 'HG_USERNAME_LOCKED: username cannot change' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function horsegpt.accounts_username_immutable() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'accounts_username_immutable') then
    create trigger accounts_username_immutable
      before update on horsegpt.accounts
      for each row execute function horsegpt.accounts_username_immutable();
  end if;
end $$;

create table if not exists horsegpt.invite_waitlist (
  id uuid primary key default gen_random_uuid(),
  house_code text not null unique check (house_code ~ '^[a-z0-9]{8,24}$'),
  email_hash text,
  phone_hash text,
  status text not null default 'waiting' check (status in ('waiting', 'invited', 'joined', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_invite_waitlist_status on horsegpt.invite_waitlist (status);
alter table horsegpt.invite_waitlist enable row level security;
alter table horsegpt.invite_waitlist force row level security;
create policy invite_waitlist_admin on horsegpt.invite_waitlist
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.invite_waitlist from public, anon, authenticated;
grant select on horsegpt.invite_waitlist to authenticated;

create table if not exists horsegpt_lockbox.parent_handoff_tokens (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  child_first_name text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table horsegpt_lockbox.parent_handoff_tokens enable row level security;
alter table horsegpt_lockbox.parent_handoff_tokens force row level security;
create policy parent_handoff_tokens_none on horsegpt_lockbox.parent_handoff_tokens
  for select to authenticated using (false);
revoke all on horsegpt_lockbox.parent_handoff_tokens from public, anon, authenticated;

create table if not exists horsegpt.rate_limit_rules (
  id uuid primary key default gen_random_uuid(),
  route_key text not null unique check (route_key ~ '^[a-z0-9_]{2,60}$'),
  window_seconds integer not null check (window_seconds between 10 and 86400),
  max_hits integer not null check (max_hits between 1 and 100000),
  per_ip boolean not null default true,
  per_phone_prefix boolean not null default false,
  per_invite_code boolean not null default false,
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_rate_limit_rules_status on horsegpt.rate_limit_rules (status);
alter table horsegpt.rate_limit_rules enable row level security;
alter table horsegpt.rate_limit_rules force row level security;
create policy rate_limit_rules_admin on horsegpt.rate_limit_rules
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.rate_limit_rules from public, anon, authenticated;
grant select on horsegpt.rate_limit_rules to authenticated;

create table if not exists horsegpt.country_allowlist (
  id uuid primary key default gen_random_uuid(),
  country_code text not null unique check (country_code ~ '^[A-Z]{2}$'),
  join_ok boolean not null default true,
  sms_ok boolean not null default true,
  status text not null default 'active' check (status in ('active', 'paused')),
  updated_at timestamptz not null default now()
);
create index if not exists idx_country_allowlist_status on horsegpt.country_allowlist (status);
alter table horsegpt.country_allowlist enable row level security;
alter table horsegpt.country_allowlist force row level security;
create policy country_allowlist_admin on horsegpt.country_allowlist
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.country_allowlist from public, anon, authenticated;
grant select on horsegpt.country_allowlist to authenticated;

insert into horsegpt.rate_limit_rules (route_key, window_seconds, max_hits, per_ip, per_phone_prefix, per_invite_code)
values
  ('join_open', 600, 30, true, false, true),
  ('sms_otp_send', 600, 8, true, true, false),
  ('public_ai', 60, 20, true, false, false)
on conflict (route_key) do nothing;

insert into horsegpt.country_allowlist (country_code, join_ok, sms_ok)
values ('US', true, true), ('CA', true, true)
on conflict (country_code) do nothing;

create or replace function horsegpt.invite_status(p_code text)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v text;
begin
  if p_code is null or btrim(p_code) = '' then return 'unknown'; end if;
  if left(p_code, 1) = '@' then
    if exists (select 1 from horsegpt.accounts a where a.username = substr(p_code, 2) and a.status = 'active') then
      return 'ok';
    end if;
    return 'unknown';
  end if;
  if exists (select 1 from horsegpt.invite_waitlist w where w.house_code = p_code and w.status in ('waiting', 'invited')) then
    return 'ok';
  end if;
  select case
    when i.revoked_at is not null then 'revoked'
    when i.used_at is not null then 'used'
    when i.expires_at < now() then 'expired'
    else 'ok' end
    into v
  from horsegpt.invite_links i where i.code = p_code;
  return coalesce(v, 'unknown');
end $$;

create or replace function horsegpt.invite_open(p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_status text := horsegpt.invite_status(p_code);
begin
  if v_status = 'ok' and left(coalesce(p_code, ''), 1) <> '@'
     and not exists (select 1 from horsegpt.invite_waitlist w where w.house_code = p_code) then
    update horsegpt.invite_links
       set opened_at = coalesce(opened_at, now()), open_count = least(open_count + 1, 1000000)
     where code = p_code;
  end if;
  return v_status;
end $$;

revoke all on function horsegpt.invite_email_hint(text) from public, anon;
revoke all on function horsegpt.invite_phone_hint(text) from public, anon;
grant execute on function horsegpt.invite_email_hint(text) to authenticated;
grant execute on function horsegpt.invite_phone_hint(text) to authenticated;
grant execute on function horsegpt.invite_status(text) to anon, authenticated;
grant execute on function horsegpt.invite_open(text) to anon, authenticated;

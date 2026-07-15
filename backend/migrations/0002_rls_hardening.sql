-- HorseGPT migration 0002_rls_hardening
-- PRD: P0-1, P0-2, P0-3
-- Apply after 0001_initial.sql. Safe to re-run (drop policy / create or replace).

-- ---------------------------------------------------------------------------
-- P0-1 · Org bootstrap without privilege escalation
-- ---------------------------------------------------------------------------

create or replace function public.is_org_admin(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = p_org_id
      and m.user_id = (select auth.uid())
      and m.role in ('owner', 'admin')
  );
$$;

-- Atomic create: org + creator as owner. Only safe onboarding path.
create or replace function public.create_org(p_name text)
returns public.orgs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org public.orgs;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'not authenticated';
  end if;
  if p_name is null or length(trim(p_name)) = 0 then
    raise exception 'name required';
  end if;

  insert into public.orgs (name)
  values (trim(p_name))
  returning * into v_org;

  insert into public.org_members (org_id, user_id, role)
  values (v_org.id, v_uid, 'owner');

  return v_org;
end;
$$;

revoke all on function public.create_org(text) from public;
grant execute on function public.create_org(text) to authenticated;

-- Close open org insert (was: any authed user insert any org row)
drop policy if exists orgs_insert_authenticated on public.orgs;
-- Org rows are created only via create_org() (security definer).

-- Drop ALL self-insert membership policies. Empty-org bootstrap via
-- `not exists (select … from org_members)` is unsafe under RLS: the
-- subquery is subject to the caller's SELECT policies, so a non-member
-- cannot see existing owners and the check falsely passes (tenant takeover).
-- Only safe paths: create_org() (security definer) and admin-gated insert.
drop policy if exists org_members_insert_self_owner_bootstrap on public.org_members;
drop policy if exists org_members_insert_bootstrap_owner on public.org_members;

-- Existing owners/admins may add other members (any role they choose at insert)
drop policy if exists org_members_insert_by_admin on public.org_members;
create policy org_members_insert_by_admin on public.org_members
  for insert to authenticated
  with check (public.is_org_admin(org_id));

-- ---------------------------------------------------------------------------
-- P0-2 · Users cannot self-issue verified / merged / suspended
-- ---------------------------------------------------------------------------
-- Service-role (or a future verify_profile RPC) is the only path to 'verified'.

drop policy if exists profiles_insert_org_writer on public.profiles;
create policy profiles_insert_org_writer on public.profiles
  for insert to authenticated
  with check (
    status in ('ghost', 'claimed')
    and claimed_by is null
    and (
      auth_user_id = (select auth.uid())
      or (owner_org_id is not null and public.is_org_writer(owner_org_id))
    )
  );

drop policy if exists profiles_update_owner on public.profiles;
create policy profiles_update_owner on public.profiles
  for update to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (owner_org_id is not null and public.is_org_writer(owner_org_id))
  )
  with check (
    status in ('ghost', 'claimed')
    and (
      auth_user_id = (select auth.uid())
      or (owner_org_id is not null and public.is_org_writer(owner_org_id))
    )
  );

-- ---------------------------------------------------------------------------
-- P0-3 · Public profile reads must not leak private columns (facts, etc.)
-- ---------------------------------------------------------------------------
-- Base-table SELECT no longer allows "any ghost/claimed/verified" to everyone.
-- Public surface is profiles_public view (safe columns only).

drop policy if exists profiles_select_anon_public on public.profiles;
drop policy if exists profiles_select_public_or_member on public.profiles;

create policy profiles_select_self_or_member on public.profiles
  for select to authenticated
  using (
    auth_user_id = (select auth.uid())
    or (owner_org_id is not null and public.is_org_member(owner_org_id))
  );

-- SECURITY DEFINER view: exposes only whitelisted columns for public statuses.
create or replace view public.profiles_public
with (security_invoker = false) as
select
  id,
  kind,
  status,
  slug,
  display_name,
  vertical
from public.profiles
where status in ('ghost', 'claimed', 'verified');

comment on view public.profiles_public is
  'P0-3 public profile surface — no facts/auth_user_id/claimed_by/owner_org_id. Verified status readable but not self-assignable (P0-2).';

grant select on public.profiles_public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Table owners must not silently bypass RLS (Postgres default).
-- Authenticated tests / accidental owner sessions stay under policy.
-- service_role still bypasses via BYPASSRLS when that role exists.
-- ---------------------------------------------------------------------------
alter table public.orgs force row level security;
alter table public.org_members force row level security;
alter table public.profiles force row level security;
alter table public.horses force row level security;
alter table public.horse_relationships force row level security;
alter table public.conversations force row level security;
alter table public.messages force row level security;

-- ---------------------------------------------------------------------------
-- Acceptance notes (run as authenticated JWT, NEVER service_role)
-- ---------------------------------------------------------------------------
-- P0-1: user B INSERT into org_members for user A's org → fail
-- P0-1: select public.create_org('Test') → org + owner row
-- P0-2: insert/update profiles with status='verified' → fail
-- P0-3: select facts from profiles as non-member → fail / zero rows;
--       select * from profiles_public → no facts column

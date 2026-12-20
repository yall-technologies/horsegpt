-- Day-1 privacy: public-by-default audience, VetVault private grants, display_name_safe, lent-card restrict.
-- Additive. Undo: supabase/undo/UNDO_20261221010200_horsegpt_day1_privacy.sql

alter table horsegpt.animals add column if not exists audience text not null default 'public';
alter table horsegpt.profiles add column if not exists audience text;
alter table horsegpt.care_records add column if not exists audience text not null default 'private';
alter table horsegpt.feed_plans add column if not exists audience text not null default 'private';
alter table horsegpt.medication_plans add column if not exists audience text not null default 'private';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'animals_audience_check') then
    alter table horsegpt.animals add constraint animals_audience_check
      check (audience in ('public', 'members', 'team', 'owner'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'care_records_audience_check') then
    alter table horsegpt.care_records add constraint care_records_audience_check
      check (audience in ('public', 'members', 'team', 'private'));
  end if;
end $$;

create table if not exists horsegpt.vetvault_access_grants (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  owner_id uuid not null,
  grantee_id uuid not null,
  status text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_vetvault_access_grants_owner on horsegpt.vetvault_access_grants (owner_id, status);
create index if not exists idx_vetvault_access_grants_grantee on horsegpt.vetvault_access_grants (grantee_id, status);
alter table horsegpt.vetvault_access_grants enable row level security;
alter table horsegpt.vetvault_access_grants force row level security;
create policy vetvault_access_grants_party on horsegpt.vetvault_access_grants
  for select to authenticated
  using (owner_id = (select auth.uid()) or grantee_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.vetvault_access_grants from public, anon, authenticated;
grant select on horsegpt.vetvault_access_grants to authenticated;

create table if not exists horsegpt.lent_card_shares (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  owner_id uuid not null,
  viewer_id uuid,
  token_hash text,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_lent_card_shares_owner on horsegpt.lent_card_shares (owner_id, status);
create index if not exists idx_lent_card_shares_viewer on horsegpt.lent_card_shares (viewer_id, status);
alter table horsegpt.lent_card_shares enable row level security;
alter table horsegpt.lent_card_shares force row level security;
create policy lent_card_shares_party on horsegpt.lent_card_shares
  for select to authenticated
  using (owner_id = (select auth.uid()) or viewer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lent_card_shares from public, anon, authenticated;
grant select on horsegpt.lent_card_shares to authenticated;

create or replace function horsegpt.display_name_safe(p_user uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_first text; v_last text; v_age text;
begin
  select first_name, last_name, age_group into v_first, v_last, v_age
    from horsegpt.accounts where user_id = p_user;
  if v_first is null then return null; end if;
  if v_age = '13_17' then
    return left(v_first, 1) || case when v_last is null or v_last = '' then '' else left(v_last, 1) end;
  end if;
  return btrim(v_first || ' ' || coalesce(v_last, ''));
end $$;
revoke all on function horsegpt.display_name_safe(uuid) from public, anon;
grant execute on function horsegpt.display_name_safe(uuid) to authenticated, service_role;

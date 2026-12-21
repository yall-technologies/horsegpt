-- Lane 3 VetVault: private medical, regimens, feed, paid access toggle, Coggins + photo.
-- Undo: supabase/undo/UNDO_20261221030300_lane3_vetvault.sql


create table if not exists horsegpt.vetvault_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  kind text not null check (kind in ('medical', 'regimen', 'feed', 'coggins')),
  title text not null,
  body text,
  photo_path text,
  paid_access boolean not null default false,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_vetvault_records_owner_id on horsegpt.vetvault_records (owner_id);
alter table horsegpt.vetvault_records enable row level security;
alter table horsegpt.vetvault_records force row level security;
drop policy if exists vetvault_records_own on horsegpt.vetvault_records;
create policy vetvault_records_own on horsegpt.vetvault_records
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.vetvault_records from public, anon;
grant select, insert, update, delete on horsegpt.vetvault_records to authenticated;



create table if not exists horsegpt.vetvault_paid_toggles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  grantee_id uuid,
  paid_access boolean not null default false,
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_vetvault_paid_toggles_owner_id on horsegpt.vetvault_paid_toggles (owner_id);
alter table horsegpt.vetvault_paid_toggles enable row level security;
alter table horsegpt.vetvault_paid_toggles force row level security;
drop policy if exists vetvault_paid_toggles_own on horsegpt.vetvault_paid_toggles;
create policy vetvault_paid_toggles_own on horsegpt.vetvault_paid_toggles
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.vetvault_paid_toggles from public, anon;
grant select, insert, update, delete on horsegpt.vetvault_paid_toggles to authenticated;


create or replace function horsegpt.vetvault_save_coggins_photo(
  p_animal uuid, p_title text, p_body text, p_photo text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not exists (
    select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = v_uid
  ) and not exists (
    select 1 from horsegpt.vetvault_access_grants g
     where g.animal_id = p_animal and g.grantee_id = v_uid and g.status = 'active'
       and (g.expires_at is null or g.expires_at > now())
  ) and not exists (
    select 1 from horsegpt.animal_ties t
     where t.animal_id = p_animal and t.party_user_id = v_uid
       and t.role = 'barn_manager' and t.status = 'active'
  ) then
    raise exception 'Only the owner, a VetVault grantee, or a barn manager can file Coggins' using errcode = '42501';
  end if;
  insert into horsegpt.vetvault_records (owner_id, animal_id, kind, title, body, photo_path)
  values (v_uid, p_animal, 'coggins', p_title, p_body, p_photo)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function horsegpt.vetvault_save_coggins_photo(uuid, text, text, text) from public, anon;
grant execute on function horsegpt.vetvault_save_coggins_photo(uuid, text, text, text) to authenticated;

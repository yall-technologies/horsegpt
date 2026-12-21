-- Lane 3 ranch and ag mini-apps.
-- Undo: supabase/undo/UNDO_20261221030800_lane3_ranch.sql

create table if not exists horsegpt.ranchsky_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  barn_label text,
  note text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_ranchsky_notes_owner_id on horsegpt.ranchsky_notes (owner_id);
alter table horsegpt.ranchsky_notes enable row level security;
alter table horsegpt.ranchsky_notes force row level security;
drop policy if exists ranchsky_notes_own on horsegpt.ranchsky_notes;
create policy ranchsky_notes_own on horsegpt.ranchsky_notes
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.ranchsky_notes from public, anon;
grant select, insert, update, delete on horsegpt.ranchsky_notes to authenticated;


create table if not exists horsegpt.herdbook_animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  herd_label text,
  status text not null default 'active' check (status in ('active', 'sold')),
  created_at timestamptz not null default now()
);
create index if not exists idx_herdbook_animals_owner_id on horsegpt.herdbook_animals (owner_id);
alter table horsegpt.herdbook_animals enable row level security;
alter table horsegpt.herdbook_animals force row level security;
drop policy if exists herdbook_animals_own on horsegpt.herdbook_animals;
create policy herdbook_animals_own on horsegpt.herdbook_animals
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.herdbook_animals from public, anon;
grant select, insert, update, delete on horsegpt.herdbook_animals to authenticated;


create table if not exists horsegpt.acrebook_parcels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  parcel_label text not null,
  kind text not null check (kind in ('ranch', 'pasture', 'arena')),
  map_json jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_acrebook_parcels_owner_id on horsegpt.acrebook_parcels (owner_id);
alter table horsegpt.acrebook_parcels enable row level security;
alter table horsegpt.acrebook_parcels force row level security;
drop policy if exists acrebook_parcels_own on horsegpt.acrebook_parcels;
create policy acrebook_parcels_own on horsegpt.acrebook_parcels
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.acrebook_parcels from public, anon;
grant select, insert, update, delete on horsegpt.acrebook_parcels to authenticated;


create table if not exists horsegpt.hayfield_lots (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  lot_label text not null,
  tons numeric,
  status text not null default 'standing' check (status in ('standing', 'cut', 'stored')),
  created_at timestamptz not null default now()
);
create index if not exists idx_hayfield_lots_owner_id on horsegpt.hayfield_lots (owner_id);
alter table horsegpt.hayfield_lots enable row level security;
alter table horsegpt.hayfield_lots force row level security;
drop policy if exists hayfield_lots_own on horsegpt.hayfield_lots;
create policy hayfield_lots_own on horsegpt.hayfield_lots
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.hayfield_lots from public, anon;
grant select, insert, update, delete on horsegpt.hayfield_lots to authenticated;


create table if not exists horsegpt.homestead_places (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  place_label text not null,
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_homestead_places_owner_id on horsegpt.homestead_places (owner_id);
alter table horsegpt.homestead_places enable row level security;
alter table horsegpt.homestead_places force row level security;
drop policy if exists homestead_places_own on horsegpt.homestead_places;
create policy homestead_places_own on horsegpt.homestead_places
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.homestead_places from public, anon;
grant select, insert, update, delete on horsegpt.homestead_places to authenticated;


create table if not exists horsegpt.barnpets_animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid not null,
  pet_kind text not null default 'barn_pet',
  status text not null default 'active' check (status in ('active', 'archived')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnpets_animals_owner_id on horsegpt.barnpets_animals (owner_id);
alter table horsegpt.barnpets_animals enable row level security;
alter table horsegpt.barnpets_animals force row level security;
drop policy if exists barnpets_animals_own on horsegpt.barnpets_animals;
create policy barnpets_animals_own on horsegpt.barnpets_animals
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnpets_animals from public, anon;
grant select, insert, update, delete on horsegpt.barnpets_animals to authenticated;


create table if not exists horsegpt.safehaven_cases (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  title text not null,
  status text not null default 'open' check (status in ('open', 'placed', 'closed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_safehaven_cases_owner_id on horsegpt.safehaven_cases (owner_id);
alter table horsegpt.safehaven_cases enable row level security;
alter table horsegpt.safehaven_cases force row level security;
drop policy if exists safehaven_cases_own on horsegpt.safehaven_cases;
create policy safehaven_cases_own on horsegpt.safehaven_cases
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.safehaven_cases from public, anon;
grant select, insert, update, delete on horsegpt.safehaven_cases to authenticated;


create table if not exists horsegpt.ranchwatch_alerts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null,
  status text not null default 'open' check (status in ('open', 'acked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_ranchwatch_alerts_owner_id on horsegpt.ranchwatch_alerts (owner_id);
alter table horsegpt.ranchwatch_alerts enable row level security;
alter table horsegpt.ranchwatch_alerts force row level security;
drop policy if exists ranchwatch_alerts_own on horsegpt.ranchwatch_alerts;
create policy ranchwatch_alerts_own on horsegpt.ranchwatch_alerts
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.ranchwatch_alerts from public, anon;
grant select, insert, update, delete on horsegpt.ranchwatch_alerts to authenticated;


create table if not exists horsegpt.barnkit_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  item_label text not null,
  status text not null default 'ready' check (status in ('ready', 'out', 'repair')),
  created_at timestamptz not null default now()
);
create index if not exists idx_barnkit_items_owner_id on horsegpt.barnkit_items (owner_id);
alter table horsegpt.barnkit_items enable row level security;
alter table horsegpt.barnkit_items force row level security;
drop policy if exists barnkit_items_own on horsegpt.barnkit_items;
create policy barnkit_items_own on horsegpt.barnkit_items
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.barnkit_items from public, anon;
grant select, insert, update, delete on horsegpt.barnkit_items to authenticated;


create table if not exists horsegpt.brandbook_marks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  animal_id uuid,
  brand_label text not null,
  inspected_on date,
  status text not null default 'recorded' check (status in ('recorded', 'inspected', 'expired')),
  created_at timestamptz not null default now()
);
create index if not exists idx_brandbook_marks_owner_id on horsegpt.brandbook_marks (owner_id);
alter table horsegpt.brandbook_marks enable row level security;
alter table horsegpt.brandbook_marks force row level security;
drop policy if exists brandbook_marks_own on horsegpt.brandbook_marks;
create policy brandbook_marks_own on horsegpt.brandbook_marks
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.brandbook_marks from public, anon;
grant select, insert, update, delete on horsegpt.brandbook_marks to authenticated;

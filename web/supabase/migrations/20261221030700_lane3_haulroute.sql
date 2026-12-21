-- Lane 3 HaulRoute: trip rosters sharing feed and pickup with haulers and companions.
-- Undo: supabase/undo/UNDO_20261221030700_lane3_haulroute.sql


create table if not exists horsegpt.haulroute_trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  title text not null,
  starts_on date,
  status text not null default 'planned' check (status in ('planned', 'rolling', 'done')),
  created_at timestamptz not null default now()
);
create index if not exists idx_haulroute_trips_owner_id on horsegpt.haulroute_trips (owner_id);
alter table horsegpt.haulroute_trips enable row level security;
alter table horsegpt.haulroute_trips force row level security;
drop policy if exists haulroute_trips_own on horsegpt.haulroute_trips;
create policy haulroute_trips_own on horsegpt.haulroute_trips
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.haulroute_trips from public, anon;
grant select, insert, update, delete on horsegpt.haulroute_trips to authenticated;



create table if not exists horsegpt.haulroute_roster (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  trip_id uuid not null,
  animal_id uuid not null,
  feed_notes text,
  pickup_notes text,
  hauler_label text,
  companion_label text,
  status text not null default 'listed' check (status in ('listed', 'loaded', 'delivered')),
  created_at timestamptz not null default now()
);
create index if not exists idx_haulroute_roster_owner_id on horsegpt.haulroute_roster (owner_id);
create index if not exists idx_haulroute_roster_trip_id on horsegpt.haulroute_roster (trip_id);
alter table horsegpt.haulroute_roster enable row level security;
alter table horsegpt.haulroute_roster force row level security;
drop policy if exists haulroute_roster_own on horsegpt.haulroute_roster;
create policy haulroute_roster_own on horsegpt.haulroute_roster
  for all to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.haulroute_roster from public, anon;
grant select, insert, update, delete on horsegpt.haulroute_roster to authenticated;


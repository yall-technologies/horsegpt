-- Lane 2 sport and pro apps: RunClock, RideLog, PostTime, RideOut, ProDesk. Additive.
-- Undo: supabase/undo/UNDO_20261221020400_horsegpt_lane2_sport_pro.sql

create table if not exists horsegpt.lane2_run_clocks (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null,
  horse_uuid uuid,
  practice_ms integer not null,
  split_ms integer,
  status text not null default 'saved' check (status in ('saved', 'void'))
);
create index if not exists idx_lane2_run_clocks_rider on horsegpt.lane2_run_clocks (rider_id, status);
alter table horsegpt.lane2_run_clocks enable row level security;
alter table horsegpt.lane2_run_clocks force row level security;
drop policy if exists lane2_run_clocks_own on horsegpt.lane2_run_clocks;
create policy lane2_run_clocks_own on horsegpt.lane2_run_clocks
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_run_clocks_insert on horsegpt.lane2_run_clocks;
create policy lane2_run_clocks_insert on horsegpt.lane2_run_clocks
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_run_clocks_update on horsegpt.lane2_run_clocks;
create policy lane2_run_clocks_update on horsegpt.lane2_run_clocks
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_run_clocks_delete on horsegpt.lane2_run_clocks;
create policy lane2_run_clocks_delete on horsegpt.lane2_run_clocks
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_run_clocks from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_run_clocks to authenticated;

create table if not exists horsegpt.lane2_ride_logs (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null,
  horse_uuid uuid not null,
  drill_label text not null,
  minutes integer not null,
  notes text,
  status text not null default 'logged' check (status in ('logged', 'void'))
);
create index if not exists idx_lane2_ride_logs_rider on horsegpt.lane2_ride_logs (rider_id, status);
create index if not exists idx_lane2_ride_logs_horse on horsegpt.lane2_ride_logs (horse_uuid);
alter table horsegpt.lane2_ride_logs enable row level security;
alter table horsegpt.lane2_ride_logs force row level security;
drop policy if exists lane2_ride_logs_own on horsegpt.lane2_ride_logs;
create policy lane2_ride_logs_own on horsegpt.lane2_ride_logs
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_ride_logs_insert on horsegpt.lane2_ride_logs;
create policy lane2_ride_logs_insert on horsegpt.lane2_ride_logs
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_ride_logs_update on horsegpt.lane2_ride_logs;
create policy lane2_ride_logs_update on horsegpt.lane2_ride_logs
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_ride_logs_delete on horsegpt.lane2_ride_logs;
create policy lane2_ride_logs_delete on horsegpt.lane2_ride_logs
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_ride_logs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_ride_logs to authenticated;

create table if not exists horsegpt.lane2_post_cards (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  race_label text not null,
  pick_label text not null,
  points integer not null default 0,
  bet_kind text not null default 'none' check (bet_kind = 'none'),
  status text not null default 'open' check (status in ('open', 'scored'))
);
create index if not exists idx_lane2_post_cards_member on horsegpt.lane2_post_cards (member_id, status);
alter table horsegpt.lane2_post_cards enable row level security;
alter table horsegpt.lane2_post_cards force row level security;
drop policy if exists lane2_post_cards_own on horsegpt.lane2_post_cards;
create policy lane2_post_cards_own on horsegpt.lane2_post_cards
  for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_post_cards_insert on horsegpt.lane2_post_cards;
create policy lane2_post_cards_insert on horsegpt.lane2_post_cards
  for insert to authenticated with check (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_post_cards_update on horsegpt.lane2_post_cards;
create policy lane2_post_cards_update on horsegpt.lane2_post_cards
  for update to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin())
  with check (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_post_cards_delete on horsegpt.lane2_post_cards;
create policy lane2_post_cards_delete on horsegpt.lane2_post_cards
  for delete to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_post_cards from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_post_cards to authenticated;

create table if not exists horsegpt.lane2_trail_rides (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null,
  horse_uuid uuid,
  miles_tenths integer not null default 0,
  gps_json jsonb not null default '{}'::jsonb,
  status text not null default 'saved' check (status in ('saved', 'void'))
);
create index if not exists idx_lane2_trail_rides_rider on horsegpt.lane2_trail_rides (rider_id, status);
alter table horsegpt.lane2_trail_rides enable row level security;
alter table horsegpt.lane2_trail_rides force row level security;
drop policy if exists lane2_trail_rides_own on horsegpt.lane2_trail_rides;
create policy lane2_trail_rides_own on horsegpt.lane2_trail_rides
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_trail_rides_insert on horsegpt.lane2_trail_rides;
create policy lane2_trail_rides_insert on horsegpt.lane2_trail_rides
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_trail_rides_update on horsegpt.lane2_trail_rides;
create policy lane2_trail_rides_update on horsegpt.lane2_trail_rides
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_trail_rides_delete on horsegpt.lane2_trail_rides;
create policy lane2_trail_rides_delete on horsegpt.lane2_trail_rides
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_trail_rides from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_trail_rides to authenticated;

create table if not exists horsegpt.lane2_pro_clients (
  id uuid primary key default gen_random_uuid(),
  pro_id uuid not null,
  client_uuid uuid not null,
  horse_uuid uuid,
  role_kind text not null check (role_kind in ('vet', 'farrier', 'trainer', 'hauler')),
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed')),
  claim_token text,
  status text not null default 'active' check (status in ('active', 'closed'))
);
create index if not exists idx_lane2_pro_clients_pro on horsegpt.lane2_pro_clients (pro_id, status);
create index if not exists idx_lane2_pro_clients_client on horsegpt.lane2_pro_clients (client_uuid);
alter table horsegpt.lane2_pro_clients enable row level security;
alter table horsegpt.lane2_pro_clients force row level security;
drop policy if exists lane2_pro_clients_own on horsegpt.lane2_pro_clients;
create policy lane2_pro_clients_own on horsegpt.lane2_pro_clients
  for select to authenticated using (pro_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_pro_clients_insert on horsegpt.lane2_pro_clients;
create policy lane2_pro_clients_insert on horsegpt.lane2_pro_clients
  for insert to authenticated with check (pro_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_pro_clients_update on horsegpt.lane2_pro_clients;
create policy lane2_pro_clients_update on horsegpt.lane2_pro_clients
  for update to authenticated
  using (pro_id = (select auth.uid()) or horsegpt.is_admin())
  with check (pro_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_pro_clients_delete on horsegpt.lane2_pro_clients;
create policy lane2_pro_clients_delete on horsegpt.lane2_pro_clients
  for delete to authenticated using (pro_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_pro_clients from public, anon, authenticated;
grant select (id, pro_id, client_uuid, horse_uuid, role_kind, claim_status, status)
  on horsegpt.lane2_pro_clients to authenticated;
grant insert, update, delete on horsegpt.lane2_pro_clients to authenticated;

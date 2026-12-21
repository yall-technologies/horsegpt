-- Lane 2 ShowOffice: flyer import, QR check-in, draw, timing, payouts, 1099. Additive.
-- Undo: supabase/undo/UNDO_20261221020200_horsegpt_lane2_showoffice.sql

create table if not exists horsegpt.lane2_flyers (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null,
  show_id uuid,
  parsed_json jsonb not null default '{}'::jsonb,
  status text not null default 'imported' check (status in ('imported', 'published', 'failed'))
);
create index if not exists idx_lane2_flyers_producer on horsegpt.lane2_flyers (producer_id, status);
alter table horsegpt.lane2_flyers enable row level security;
alter table horsegpt.lane2_flyers force row level security;
drop policy if exists lane2_flyers_own on horsegpt.lane2_flyers;
create policy lane2_flyers_own on horsegpt.lane2_flyers
  for select to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_flyers_insert on horsegpt.lane2_flyers;
create policy lane2_flyers_insert on horsegpt.lane2_flyers
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_flyers_update on horsegpt.lane2_flyers;
create policy lane2_flyers_update on horsegpt.lane2_flyers
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_flyers_delete on horsegpt.lane2_flyers;
create policy lane2_flyers_delete on horsegpt.lane2_flyers
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_flyers from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_flyers to authenticated;

create table if not exists horsegpt.lane2_checkins (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null,
  entry_id uuid not null,
  producer_id uuid not null,
  qr_payload text not null,
  offline_ok boolean not null default true,
  status text not null default 'checked_in' check (status in ('checked_in', 'held', 'rejected'))
);
create index if not exists idx_lane2_checkins_show on horsegpt.lane2_checkins (show_id, status);
create index if not exists idx_lane2_checkins_producer on horsegpt.lane2_checkins (producer_id);
alter table horsegpt.lane2_checkins enable row level security;
alter table horsegpt.lane2_checkins force row level security;
drop policy if exists lane2_checkins_party on horsegpt.lane2_checkins;
create policy lane2_checkins_party on horsegpt.lane2_checkins
  for select to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_checkins_insert on horsegpt.lane2_checkins;
create policy lane2_checkins_insert on horsegpt.lane2_checkins
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_checkins_update on horsegpt.lane2_checkins;
create policy lane2_checkins_update on horsegpt.lane2_checkins
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_checkins_delete on horsegpt.lane2_checkins;
create policy lane2_checkins_delete on horsegpt.lane2_checkins
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_checkins from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_checkins to authenticated;

create table if not exists horsegpt.lane2_draws (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null,
  producer_id uuid not null,
  rider_id uuid not null,
  run_slot integer not null,
  gap_runs integer not null,
  status text not null default 'drawn' check (status in ('drawn', 'scratched'))
);
create index if not exists idx_lane2_draws_show on horsegpt.lane2_draws (show_id, run_slot);
create index if not exists idx_lane2_draws_producer on horsegpt.lane2_draws (producer_id);
create index if not exists idx_lane2_draws_rider on horsegpt.lane2_draws (rider_id);
alter table horsegpt.lane2_draws enable row level security;
alter table horsegpt.lane2_draws force row level security;
drop policy if exists lane2_draws_read on horsegpt.lane2_draws;
create policy lane2_draws_read on horsegpt.lane2_draws
  for select to authenticated using (
    producer_id = (select auth.uid()) or rider_id = (select auth.uid()) or horsegpt.is_admin()
  );
drop policy if exists lane2_draws_insert on horsegpt.lane2_draws;
create policy lane2_draws_insert on horsegpt.lane2_draws
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_draws_update on horsegpt.lane2_draws;
create policy lane2_draws_update on horsegpt.lane2_draws
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_draws_delete on horsegpt.lane2_draws;
create policy lane2_draws_delete on horsegpt.lane2_draws
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_draws from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_draws to authenticated;

create table if not exists horsegpt.lane2_timing_hooks (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null,
  producer_id uuid not null,
  entry_id uuid,
  source_kind text not null check (source_kind in ('laser', 'split', 'manual')),
  official_scorer boolean not null default false,
  time_ms integer not null,
  split_ms integer,
  status text not null default 'received' check (status in ('received', 'winner', 'conflict'))
);
create index if not exists idx_lane2_timing_hooks_show on horsegpt.lane2_timing_hooks (show_id, status);
create index if not exists idx_lane2_timing_hooks_producer on horsegpt.lane2_timing_hooks (producer_id);
alter table horsegpt.lane2_timing_hooks enable row level security;
alter table horsegpt.lane2_timing_hooks force row level security;
drop policy if exists lane2_timing_hooks_own on horsegpt.lane2_timing_hooks;
create policy lane2_timing_hooks_own on horsegpt.lane2_timing_hooks
  for select to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_timing_hooks_insert on horsegpt.lane2_timing_hooks;
create policy lane2_timing_hooks_insert on horsegpt.lane2_timing_hooks
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_timing_hooks_update on horsegpt.lane2_timing_hooks;
create policy lane2_timing_hooks_update on horsegpt.lane2_timing_hooks
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_timing_hooks_delete on horsegpt.lane2_timing_hooks;
create policy lane2_timing_hooks_delete on horsegpt.lane2_timing_hooks
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_timing_hooks from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_timing_hooks to authenticated;

create table if not exists horsegpt.lane2_payouts (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null,
  producer_id uuid not null,
  rider_id uuid not null,
  division_label text not null,
  place integer not null,
  money_cents integer not null,
  status text not null default 'posted' check (status in ('posted', 'void'))
);
create index if not exists idx_lane2_payouts_show on horsegpt.lane2_payouts (show_id, status);
create index if not exists idx_lane2_payouts_producer on horsegpt.lane2_payouts (producer_id);
create index if not exists idx_lane2_payouts_rider on horsegpt.lane2_payouts (rider_id, status);
alter table horsegpt.lane2_payouts enable row level security;
alter table horsegpt.lane2_payouts force row level security;
drop policy if exists lane2_payouts_party on horsegpt.lane2_payouts;
create policy lane2_payouts_party on horsegpt.lane2_payouts
  for select to authenticated using (
    producer_id = (select auth.uid()) or rider_id = (select auth.uid()) or horsegpt.is_admin()
  );
drop policy if exists lane2_payouts_insert on horsegpt.lane2_payouts;
create policy lane2_payouts_insert on horsegpt.lane2_payouts
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_payouts_update on horsegpt.lane2_payouts;
create policy lane2_payouts_update on horsegpt.lane2_payouts
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_payouts_delete on horsegpt.lane2_payouts;
create policy lane2_payouts_delete on horsegpt.lane2_payouts
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_payouts from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_payouts to authenticated;

create table if not exists horsegpt.lane2_nec_tracker (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null,
  rider_id uuid not null,
  tax_year integer not null,
  paid_cents integer not null default 0,
  threshold_cents integer not null,
  status text not null default 'under' check (status in ('under', 'reportable'))
);
create index if not exists idx_lane2_nec_tracker_producer on horsegpt.lane2_nec_tracker (producer_id, tax_year);
create index if not exists idx_lane2_nec_tracker_rider on horsegpt.lane2_nec_tracker (rider_id, tax_year);
alter table horsegpt.lane2_nec_tracker enable row level security;
alter table horsegpt.lane2_nec_tracker force row level security;
drop policy if exists lane2_nec_tracker_party on horsegpt.lane2_nec_tracker;
create policy lane2_nec_tracker_party on horsegpt.lane2_nec_tracker
  for select to authenticated using (
    producer_id = (select auth.uid()) or rider_id = (select auth.uid()) or horsegpt.is_admin()
  );
drop policy if exists lane2_nec_tracker_insert on horsegpt.lane2_nec_tracker;
create policy lane2_nec_tracker_insert on horsegpt.lane2_nec_tracker
  for insert to authenticated with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_nec_tracker_update on horsegpt.lane2_nec_tracker;
create policy lane2_nec_tracker_update on horsegpt.lane2_nec_tracker
  for update to authenticated
  using (producer_id = (select auth.uid()) or horsegpt.is_admin())
  with check (producer_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_nec_tracker_delete on horsegpt.lane2_nec_tracker;
create policy lane2_nec_tracker_delete on horsegpt.lane2_nec_tracker
  for delete to authenticated using (producer_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_nec_tracker from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_nec_tracker to authenticated;

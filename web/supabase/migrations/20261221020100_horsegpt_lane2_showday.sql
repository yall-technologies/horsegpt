-- Lane 2 ShowDay: rider entry, cart, offline packet. Additive.
-- Undo: supabase/undo/UNDO_20261221020100_horsegpt_lane2_showday.sql

create table if not exists horsegpt.lane2_rules (
  id uuid primary key default gen_random_uuid(),
  rule_key text not null unique,
  rule_int integer not null,
  label text not null,
  status text not null default 'active' check (status in ('active', 'retired'))
);
create index if not exists idx_lane2_rules_status on horsegpt.lane2_rules (status);
alter table horsegpt.lane2_rules enable row level security;
alter table horsegpt.lane2_rules force row level security;
drop policy if exists lane2_rules_read on horsegpt.lane2_rules;
create policy lane2_rules_read on horsegpt.lane2_rules
  for select to authenticated
  using ((select auth.uid()) is not null and (status = 'active' or horsegpt.is_admin()));
revoke all on horsegpt.lane2_rules from public, anon, authenticated;
grant select on horsegpt.lane2_rules to authenticated;

insert into horsegpt.lane2_rules (rule_key, rule_int, label) values
  ('nec_threshold_cents', 200000, '1099-NEC tracker threshold in cents'),
  ('draw_gap_runs', 5, 'Runs of space between a rider draws'),
  ('division_four', 4, '4D split count'),
  ('division_five', 5, '5D split count'),
  ('simulator_years', 3, 'Backdated earnings simulator years'),
  ('d_split_seconds', 1, 'Seconds between D splits'),
  ('confirm_hours', 72, 'Member-first confirmation hours'),
  ('claim_invite_hour_max', 5, 'Claim invite links per signed-in member per hour')
on conflict (rule_key) do nothing;

create table if not exists horsegpt.lane2_shows (
  id uuid primary key default gen_random_uuid(),
  event_uuid uuid not null,
  producer_uuid uuid,
  title text not null,
  town text,
  starts_on date not null,
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed')),
  claim_token text,
  owner_id uuid,
  source_key text,
  status text not null default 'open' check (status in ('open', 'closed', 'hidden'))
);
alter table horsegpt.lane2_shows add column if not exists source_key text;
create unique index if not exists lane2_shows_source_uidx on horsegpt.lane2_shows (source_key) where source_key is not null;
create index if not exists idx_lane2_shows_event on horsegpt.lane2_shows (event_uuid, status);
create index if not exists idx_lane2_shows_owner on horsegpt.lane2_shows (owner_id, status);
alter table horsegpt.lane2_shows enable row level security;
alter table horsegpt.lane2_shows force row level security;
drop policy if exists lane2_shows_read on horsegpt.lane2_shows;
create policy lane2_shows_read on horsegpt.lane2_shows
  for select to authenticated
  using ((select auth.uid()) is not null and (status <> 'hidden' or owner_id = (select auth.uid()) or horsegpt.is_admin()));
drop policy if exists lane2_shows_insert on horsegpt.lane2_shows;
create policy lane2_shows_insert on horsegpt.lane2_shows
  for insert to authenticated
  with check ((select auth.uid()) is not null and (owner_id is null or owner_id = (select auth.uid()) or horsegpt.is_admin()));
drop policy if exists lane2_shows_update on horsegpt.lane2_shows;
create policy lane2_shows_update on horsegpt.lane2_shows
  for update to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_shows_delete on horsegpt.lane2_shows;
create policy lane2_shows_delete on horsegpt.lane2_shows
  for delete to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_shows from public, anon, authenticated;
grant select (id, event_uuid, producer_uuid, title, town, starts_on, claim_status, owner_id, source_key, status)
  on horsegpt.lane2_shows to authenticated;
grant insert, update, delete on horsegpt.lane2_shows to authenticated;

create table if not exists horsegpt.lane2_entries (
  id uuid primary key default gen_random_uuid(),
  show_id uuid not null,
  rider_id uuid not null,
  horse_uuid uuid not null,
  class_label text not null,
  sidepot text,
  stall_label text,
  rv_spot text,
  idempotency_key text not null,
  status text not null default 'cart' check (status in ('cart', 'entered', 'checked_in', 'scratched')),
  unique (rider_id, idempotency_key)
);
create index if not exists idx_lane2_entries_rider on horsegpt.lane2_entries (rider_id, status);
create index if not exists idx_lane2_entries_show on horsegpt.lane2_entries (show_id, status);
create index if not exists idx_lane2_entries_horse on horsegpt.lane2_entries (horse_uuid);
alter table horsegpt.lane2_entries enable row level security;
alter table horsegpt.lane2_entries force row level security;
drop policy if exists lane2_entries_own on horsegpt.lane2_entries;
create policy lane2_entries_own on horsegpt.lane2_entries
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_entries_insert on horsegpt.lane2_entries;
create policy lane2_entries_insert on horsegpt.lane2_entries
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_entries_update on horsegpt.lane2_entries;
create policy lane2_entries_update on horsegpt.lane2_entries
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_entries_delete on horsegpt.lane2_entries;
create policy lane2_entries_delete on horsegpt.lane2_entries
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_entries from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_entries to authenticated;

create table if not exists horsegpt.lane2_cart_papers (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null,
  rider_id uuid not null,
  paper_kind text not null check (paper_kind in ('coggins', 'waiver')),
  cert_uuid uuid,
  status text not null default 'attached' check (status in ('attached', 'missing', 'expired'))
);
create index if not exists idx_lane2_cart_papers_entry on horsegpt.lane2_cart_papers (entry_id, status);
create index if not exists idx_lane2_cart_papers_rider on horsegpt.lane2_cart_papers (rider_id);
alter table horsegpt.lane2_cart_papers enable row level security;
alter table horsegpt.lane2_cart_papers force row level security;
drop policy if exists lane2_cart_papers_own on horsegpt.lane2_cart_papers;
create policy lane2_cart_papers_own on horsegpt.lane2_cart_papers
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_cart_papers_insert on horsegpt.lane2_cart_papers;
create policy lane2_cart_papers_insert on horsegpt.lane2_cart_papers
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_cart_papers_update on horsegpt.lane2_cart_papers;
create policy lane2_cart_papers_update on horsegpt.lane2_cart_papers
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_cart_papers_delete on horsegpt.lane2_cart_papers;
create policy lane2_cart_papers_delete on horsegpt.lane2_cart_papers
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_cart_papers from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_cart_papers to authenticated;

create table if not exists horsegpt.lane2_packets (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null,
  show_id uuid not null,
  qr_payload text not null,
  offline_json jsonb not null default '{}'::jsonb,
  sync_status text not null default 'saved_on_phone' check (sync_status in ('saved_on_phone', 'synced'))
);
create index if not exists idx_lane2_packets_rider on horsegpt.lane2_packets (rider_id, sync_status);
create index if not exists idx_lane2_packets_show on horsegpt.lane2_packets (show_id);
alter table horsegpt.lane2_packets enable row level security;
alter table horsegpt.lane2_packets force row level security;
drop policy if exists lane2_packets_own on horsegpt.lane2_packets;
create policy lane2_packets_own on horsegpt.lane2_packets
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_packets_insert on horsegpt.lane2_packets;
create policy lane2_packets_insert on horsegpt.lane2_packets
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_packets_update on horsegpt.lane2_packets;
create policy lane2_packets_update on horsegpt.lane2_packets
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_packets_delete on horsegpt.lane2_packets;
create policy lane2_packets_delete on horsegpt.lane2_packets
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_packets from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_packets to authenticated;

create table if not exists horsegpt.lane2_outbox (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null,
  route_key text not null,
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued', 'synced', 'failed'))
);
create index if not exists idx_lane2_outbox_rider on horsegpt.lane2_outbox (rider_id, status);
alter table horsegpt.lane2_outbox enable row level security;
alter table horsegpt.lane2_outbox force row level security;
drop policy if exists lane2_outbox_own on horsegpt.lane2_outbox;
create policy lane2_outbox_own on horsegpt.lane2_outbox
  for select to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_outbox_insert on horsegpt.lane2_outbox;
create policy lane2_outbox_insert on horsegpt.lane2_outbox
  for insert to authenticated with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_outbox_update on horsegpt.lane2_outbox;
create policy lane2_outbox_update on horsegpt.lane2_outbox
  for update to authenticated
  using (rider_id = (select auth.uid()) or horsegpt.is_admin())
  with check (rider_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_outbox_delete on horsegpt.lane2_outbox;
create policy lane2_outbox_delete on horsegpt.lane2_outbox
  for delete to authenticated using (rider_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_outbox from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_outbox to authenticated;

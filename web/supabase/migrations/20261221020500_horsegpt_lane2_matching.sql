-- Lane 2 Layer 8C matching gaps: cross-org run dedupe, money/count invariants. Additive.
-- Undo: supabase/undo/UNDO_20261221020500_horsegpt_lane2_matching.sql

create table if not exists horsegpt.lane2_run_dedupe (
  id uuid primary key default gen_random_uuid(),
  horse_uuid uuid not null,
  run_on date not null,
  time_ms integer not null,
  name_key text not null,
  org_key text not null check (org_key in ('prca', 'wpra', 'sgp', 'equi_stat', 'member')),
  money_cents integer not null default 0,
  run_count integer not null default 1,
  owner_id uuid,
  status text not null default 'kept' check (status in ('kept', 'duplicate')),
  unique (horse_uuid, run_on, time_ms, name_key)
);
alter table horsegpt.lane2_run_dedupe add column if not exists owner_id uuid;
create index if not exists idx_lane2_run_dedupe_horse on horsegpt.lane2_run_dedupe (horse_uuid, status);
create index if not exists idx_lane2_run_dedupe_owner on horsegpt.lane2_run_dedupe (owner_id, status);
alter table horsegpt.lane2_run_dedupe enable row level security;
alter table horsegpt.lane2_run_dedupe force row level security;
drop policy if exists lane2_run_dedupe_read on horsegpt.lane2_run_dedupe;
create policy lane2_run_dedupe_read on horsegpt.lane2_run_dedupe
  for select to authenticated using ((select auth.uid()) is not null);
drop policy if exists lane2_run_dedupe_insert on horsegpt.lane2_run_dedupe;
create policy lane2_run_dedupe_insert on horsegpt.lane2_run_dedupe
  for insert to authenticated
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_run_dedupe_update on horsegpt.lane2_run_dedupe;
create policy lane2_run_dedupe_update on horsegpt.lane2_run_dedupe
  for update to authenticated
  using (owner_id = (select auth.uid()) or horsegpt.is_admin())
  with check (owner_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_run_dedupe_delete on horsegpt.lane2_run_dedupe;
create policy lane2_run_dedupe_delete on horsegpt.lane2_run_dedupe
  for delete to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.lane2_run_dedupe from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_run_dedupe to authenticated;

create table if not exists horsegpt.lane2_match_holds (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  left_uuid uuid not null,
  right_uuid uuid not null,
  score integer not null,
  public_badge text not null default 'suggested' check (public_badge in ('suggested', 'linked', 'held')),
  window_hours integer not null,
  status text not null default 'open' check (status in ('open', 'confirmed', 'rejected', 'escalated'))
);
create index if not exists idx_lane2_match_holds_member on horsegpt.lane2_match_holds (member_id, status);
alter table horsegpt.lane2_match_holds enable row level security;
alter table horsegpt.lane2_match_holds force row level security;
drop policy if exists lane2_match_holds_own on horsegpt.lane2_match_holds;
create policy lane2_match_holds_own on horsegpt.lane2_match_holds
  for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_match_holds_insert on horsegpt.lane2_match_holds;
create policy lane2_match_holds_insert on horsegpt.lane2_match_holds
  for insert to authenticated with check (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_match_holds_update on horsegpt.lane2_match_holds;
create policy lane2_match_holds_update on horsegpt.lane2_match_holds
  for update to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin())
  with check (member_id = (select auth.uid()) or horsegpt.is_admin());
drop policy if exists lane2_match_holds_delete on horsegpt.lane2_match_holds;
create policy lane2_match_holds_delete on horsegpt.lane2_match_holds
  for delete to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_match_holds from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.lane2_match_holds to authenticated;

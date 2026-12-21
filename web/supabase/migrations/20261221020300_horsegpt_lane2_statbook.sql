-- Lane 2 StatBook: G2 uploads, G3 money-once, G6/G7 names, G10/G11 verify, simulator. Additive.
-- Undo: supabase/undo/UNDO_20261221020300_horsegpt_lane2_statbook.sql

create table if not exists horsegpt.lane2_member_uploads (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  source_kind text not null default 'equi_stat',
  horse_uuid uuid,
  show_id uuid,
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received', 'cascaded', 'held'))
);
create index if not exists idx_lane2_member_uploads_member on horsegpt.lane2_member_uploads (member_id, status);
alter table horsegpt.lane2_member_uploads enable row level security;
alter table horsegpt.lane2_member_uploads force row level security;
create policy lane2_member_uploads_own on horsegpt.lane2_member_uploads
  for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_member_uploads from public, anon, authenticated;
grant select on horsegpt.lane2_member_uploads to authenticated;

create table if not exists horsegpt.lane2_unclaimed_producers (
  id uuid primary key default gen_random_uuid(),
  producer_uuid uuid not null,
  show_id uuid,
  label text not null,
  claim_token text not null,
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claimed')),
  owner_id uuid
);
create index if not exists idx_lane2_unclaimed_producers_status on horsegpt.lane2_unclaimed_producers (claim_status);
create index if not exists idx_lane2_unclaimed_producers_owner on horsegpt.lane2_unclaimed_producers (owner_id);
alter table horsegpt.lane2_unclaimed_producers enable row level security;
alter table horsegpt.lane2_unclaimed_producers force row level security;
create policy lane2_unclaimed_producers_read on horsegpt.lane2_unclaimed_producers
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.lane2_unclaimed_producers from public, anon, authenticated;
grant select on horsegpt.lane2_unclaimed_producers to authenticated;

create table if not exists horsegpt.lane2_money_once (
  id uuid primary key default gen_random_uuid(),
  horse_uuid uuid not null,
  result_on date not null,
  show_label text not null,
  round_label text not null default '',
  place integer not null,
  money_cents integer not null,
  source_kind text not null default 'member_upload',
  status text not null default 'posted' check (status in ('posted', 'void')),
  unique (horse_uuid, result_on, show_label, round_label, place, money_cents)
);
create index if not exists idx_lane2_money_once_horse on horsegpt.lane2_money_once (horse_uuid, status);
alter table horsegpt.lane2_money_once enable row level security;
alter table horsegpt.lane2_money_once force row level security;
create policy lane2_money_once_read on horsegpt.lane2_money_once
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.lane2_money_once from public, anon, authenticated;
grant select on horsegpt.lane2_money_once to authenticated;

create table if not exists horsegpt.lane2_name_memory (
  id uuid primary key default gen_random_uuid(),
  scope_id uuid not null,
  horse_uuid uuid not null,
  alias text not null,
  alias_kind text not null check (alias_kind in ('barn', 'race_day', 'rider_spelling', 'registered', 'non_registered')),
  score integer not null default 0,
  status text not null default 'active' check (status in ('active', 'retired')),
  unique (scope_id, alias, alias_kind)
);
create index if not exists idx_lane2_name_memory_scope on horsegpt.lane2_name_memory (scope_id, status);
create index if not exists idx_lane2_name_memory_horse on horsegpt.lane2_name_memory (horse_uuid, status);
alter table horsegpt.lane2_name_memory enable row level security;
alter table horsegpt.lane2_name_memory force row level security;
create policy lane2_name_memory_scope on horsegpt.lane2_name_memory
  for select to authenticated using (scope_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_name_memory from public, anon, authenticated;
grant select on horsegpt.lane2_name_memory to authenticated;

create table if not exists horsegpt.lane2_name_undo (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null,
  actor_id uuid not null,
  reason text not null,
  status text not null default 'logged' check (status in ('logged', 'applied'))
);
create index if not exists idx_lane2_name_undo_actor on horsegpt.lane2_name_undo (actor_id, status);
alter table horsegpt.lane2_name_undo enable row level security;
alter table horsegpt.lane2_name_undo force row level security;
create policy lane2_name_undo_admin on horsegpt.lane2_name_undo
  for select to authenticated using (actor_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_name_undo from public, anon, authenticated;
grant select on horsegpt.lane2_name_undo to authenticated;

create table if not exists horsegpt.lane2_result_verify (
  id uuid primary key default gen_random_uuid(),
  horse_uuid uuid not null,
  member_id uuid not null,
  trust_layer text not null default 'member_upload' check (trust_layer in ('member_upload', 'confirmed')),
  confirm_role text check (confirm_role in ('rider', 'pull', 'producer')),
  flag_status text not null default 'clear' check (flag_status in ('clear', 'flagged', 'appealed')),
  status text not null default 'open' check (status in ('open', 'closed'))
);
create index if not exists idx_lane2_result_verify_horse on horsegpt.lane2_result_verify (horse_uuid, status);
create index if not exists idx_lane2_result_verify_member on horsegpt.lane2_result_verify (member_id, status);
alter table horsegpt.lane2_result_verify enable row level security;
alter table horsegpt.lane2_result_verify force row level security;
create policy lane2_result_verify_read on horsegpt.lane2_result_verify
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.lane2_result_verify from public, anon, authenticated;
grant select on horsegpt.lane2_result_verify to authenticated;

create table if not exists horsegpt.lane2_earn_sim (
  id uuid primary key default gen_random_uuid(),
  horse_uuid uuid not null,
  member_id uuid not null,
  years_back integer not null,
  division_count integer not null,
  simulated_cents integer not null default 0,
  status text not null default 'ready' check (status in ('ready', 'stale'))
);
create index if not exists idx_lane2_earn_sim_member on horsegpt.lane2_earn_sim (member_id, status);
create index if not exists idx_lane2_earn_sim_horse on horsegpt.lane2_earn_sim (horse_uuid);
alter table horsegpt.lane2_earn_sim enable row level security;
alter table horsegpt.lane2_earn_sim force row level security;
create policy lane2_earn_sim_own on horsegpt.lane2_earn_sim
  for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.lane2_earn_sim from public, anon, authenticated;
grant select on horsegpt.lane2_earn_sim to authenticated;

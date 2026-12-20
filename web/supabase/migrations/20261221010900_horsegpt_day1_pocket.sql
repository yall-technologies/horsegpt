-- Day-1 Pocket G1-G12 interconnection tables. Additive.
-- Undo: supabase/undo/UNDO_20261221010900_horsegpt_day1_pocket.sql

create table if not exists horsegpt.report_formats (
  id uuid primary key default gen_random_uuid(),
  code_key text not null unique check (code_key in ('equi_stat', 'aqha', 'nbha', 'wpra')),
  label text not null,
  format_json jsonb not null default '{}'::jsonb,
  status text not null default 'active' check (status in ('active', 'retired'))
);
create index if not exists idx_report_formats_status on horsegpt.report_formats (status);
alter table horsegpt.report_formats enable row level security;
alter table horsegpt.report_formats force row level security;
create policy report_formats_read on horsegpt.report_formats
  for select to authenticated using (status = 'active' or horsegpt.is_admin());
revoke all on horsegpt.report_formats from public, anon, authenticated;
grant select on horsegpt.report_formats to authenticated;

insert into horsegpt.report_formats (code_key, label) values
  ('equi_stat', 'Equi-Stat'), ('aqha', 'AQHA'), ('nbha', 'NBHA'), ('wpra', 'WPRA')
on conflict (code_key) do nothing;

create table if not exists horsegpt.unclaimed_events (
  id uuid primary key default gen_random_uuid(),
  producer_name text not null,
  event_name text not null,
  starts_on date,
  status text not null default 'unclaimed' check (status in ('unclaimed', 'claimed', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists idx_unclaimed_events_status on horsegpt.unclaimed_events (status);
alter table horsegpt.unclaimed_events enable row level security;
alter table horsegpt.unclaimed_events force row level security;
create policy unclaimed_events_read on horsegpt.unclaimed_events
  for select to authenticated using (status <> 'hidden' or horsegpt.is_admin());
revoke all on horsegpt.unclaimed_events from public, anon, authenticated;
grant select on horsegpt.unclaimed_events to authenticated;

create table if not exists horsegpt.match_candidates (
  id uuid primary key default gen_random_uuid(),
  left_kind text not null,
  left_id uuid not null,
  right_kind text not null,
  right_id uuid not null,
  score integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);
create index if not exists idx_match_candidates_status on horsegpt.match_candidates (status);
alter table horsegpt.match_candidates enable row level security;
alter table horsegpt.match_candidates force row level security;
create policy match_candidates_admin on horsegpt.match_candidates
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.match_candidates from public, anon, authenticated;
grant select on horsegpt.match_candidates to authenticated;

create table if not exists horsegpt.result_money_fingerprints (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  result_on date not null,
  show_name text not null,
  round_label text not null default '',
  place integer not null,
  money_cents integer not null,
  status text not null default 'posted' check (status in ('posted', 'void')),
  unique (animal_id, result_on, show_name, round_label, place, money_cents)
);
create index if not exists idx_result_money_fingerprints_animal on horsegpt.result_money_fingerprints (animal_id, status);
alter table horsegpt.result_money_fingerprints enable row level security;
alter table horsegpt.result_money_fingerprints force row level security;
create policy result_money_fingerprints_read on horsegpt.result_money_fingerprints
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.result_money_fingerprints from public, anon, authenticated;
grant select on horsegpt.result_money_fingerprints to authenticated;

create table if not exists horsegpt.owner_of_record (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  owner_name text not null,
  started_on date not null,
  ended_on date,
  source text not null default 'papers',
  status text not null default 'current' check (status in ('current', 'past')),
  created_at timestamptz not null default now()
);
create index if not exists idx_owner_of_record_animal on horsegpt.owner_of_record (animal_id, status);
alter table horsegpt.owner_of_record enable row level security;
alter table horsegpt.owner_of_record force row level security;
create policy owner_of_record_read on horsegpt.owner_of_record
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.owner_of_record from public, anon, authenticated;
grant select on horsegpt.owner_of_record to authenticated;

create table if not exists horsegpt.paper_field_maps (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid,
  registry_ref text,
  field_key text not null,
  page integer,
  box text,
  quote text,
  status text not null default 'mapped' check (status in ('mapped', 'conflict')),
  created_at timestamptz not null default now()
);
create index if not exists idx_paper_field_maps_animal on horsegpt.paper_field_maps (animal_id, status);
alter table horsegpt.paper_field_maps enable row level security;
alter table horsegpt.paper_field_maps force row level security;
create policy paper_field_maps_admin on horsegpt.paper_field_maps
  for select to authenticated using (horsegpt.is_admin() or (select auth.uid()) is not null);
revoke all on horsegpt.paper_field_maps from public, anon, authenticated;
grant select on horsegpt.paper_field_maps to authenticated;

create table if not exists horsegpt.horse_name_aliases (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  alias text not null,
  alias_kind text not null check (alias_kind in ('barn', 'race_day', 'rider_spelling', 'registered')),
  status text not null default 'active' check (status in ('active', 'retired')),
  unique (animal_id, alias, alias_kind)
);
create index if not exists idx_horse_name_aliases_animal on horsegpt.horse_name_aliases (animal_id, status);
alter table horsegpt.horse_name_aliases enable row level security;
alter table horsegpt.horse_name_aliases force row level security;
create policy horse_name_aliases_read on horsegpt.horse_name_aliases
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.horse_name_aliases from public, anon, authenticated;
grant select on horsegpt.horse_name_aliases to authenticated;

create table if not exists horsegpt.match_undo_log (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid,
  undone_by uuid,
  reason text not null,
  status text not null default 'logged' check (status in ('logged', 'applied')),
  created_at timestamptz not null default now()
);
create index if not exists idx_match_undo_log_status on horsegpt.match_undo_log (status);
alter table horsegpt.match_undo_log enable row level security;
alter table horsegpt.match_undo_log force row level security;
create policy match_undo_log_admin on horsegpt.match_undo_log
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.match_undo_log from public, anon, authenticated;
grant select on horsegpt.match_undo_log to authenticated;

create table if not exists horsegpt.result_conflict_flags (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid,
  detail text not null,
  trust_layer text not null default 'member_upload' check (trust_layer in ('member_upload', 'confirmed')),
  status text not null default 'open' check (status in ('open', 'appealed', 'resolved')),
  created_at timestamptz not null default now()
);
create index if not exists idx_result_conflict_flags_status on horsegpt.result_conflict_flags (status);
alter table horsegpt.result_conflict_flags enable row level security;
alter table horsegpt.result_conflict_flags force row level security;
create policy result_conflict_flags_read on horsegpt.result_conflict_flags
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.result_conflict_flags from public, anon, authenticated;
grant select on horsegpt.result_conflict_flags to authenticated;

create table if not exists horsegpt.horse_ownership_shares (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  user_id uuid not null,
  share_bps integer not null check (share_bps between 1 and 10000),
  permission text not null default 'view' check (permission in ('view', 'add_records', 'edit')),
  status text not null default 'active' check (status in ('active', 'ended')),
  unique (animal_id, user_id)
);
create index if not exists idx_horse_ownership_shares_user on horsegpt.horse_ownership_shares (user_id, status);
alter table horsegpt.horse_ownership_shares enable row level security;
alter table horsegpt.horse_ownership_shares force row level security;
create policy horse_ownership_shares_party on horsegpt.horse_ownership_shares
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.horse_ownership_shares from public, anon, authenticated;
grant select on horsegpt.horse_ownership_shares to authenticated;

create table if not exists horsegpt.haul_trip_shares (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null,
  user_id uuid not null,
  share_kind text not null check (share_kind in ('feed', 'pickup', 'roster')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_haul_trip_shares_user on horsegpt.haul_trip_shares (user_id, status);
alter table horsegpt.haul_trip_shares enable row level security;
alter table horsegpt.haul_trip_shares force row level security;
create policy haul_trip_shares_own on horsegpt.haul_trip_shares
  for select to authenticated using (user_id = (select auth.uid()) or horsegpt.is_admin());
revoke all on horsegpt.haul_trip_shares from public, anon, authenticated;
grant select on horsegpt.haul_trip_shares to authenticated;

create table if not exists horsegpt.taxonomy_aliases (
  id uuid primary key default gen_random_uuid(),
  raw_label text not null,
  canonical_label text not null,
  kind text not null check (kind in ('breed', 'discipline', 'color', 'venue')),
  status text not null default 'active' check (status in ('active', 'retired')),
  unique (raw_label, kind)
);
create index if not exists idx_taxonomy_aliases_status on horsegpt.taxonomy_aliases (status);
alter table horsegpt.taxonomy_aliases enable row level security;
alter table horsegpt.taxonomy_aliases force row level security;
create policy taxonomy_aliases_read on horsegpt.taxonomy_aliases
  for select to authenticated using (status = 'active' or horsegpt.is_admin());
revoke all on horsegpt.taxonomy_aliases from public, anon, authenticated;
grant select on horsegpt.taxonomy_aliases to authenticated;

create table if not exists horsegpt.show_office_timer_hooks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid,
  source text not null default 'laser',
  payload_json jsonb not null default '{}'::jsonb,
  status text not null default 'received' check (status in ('received', 'applied', 'failed')),
  created_at timestamptz not null default now()
);
create index if not exists idx_show_office_timer_hooks_status on horsegpt.show_office_timer_hooks (status);
alter table horsegpt.show_office_timer_hooks enable row level security;
alter table horsegpt.show_office_timer_hooks force row level security;
create policy show_office_timer_hooks_admin on horsegpt.show_office_timer_hooks
  for select to authenticated using (horsegpt.is_admin());
revoke all on horsegpt.show_office_timer_hooks from public, anon, authenticated;
grant select on horsegpt.show_office_timer_hooks to authenticated;

create table if not exists horsegpt.ancestor_stubs (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null,
  role text not null check (role in ('sire', 'dam')),
  stub_name text not null,
  status text not null default 'stub' check (status in ('stub', 'linked')),
  created_at timestamptz not null default now()
);
create index if not exists idx_ancestor_stubs_animal on horsegpt.ancestor_stubs (animal_id, status);
alter table horsegpt.ancestor_stubs enable row level security;
alter table horsegpt.ancestor_stubs force row level security;
create policy ancestor_stubs_read on horsegpt.ancestor_stubs
  for select to authenticated using ((select auth.uid()) is not null);
revoke all on horsegpt.ancestor_stubs from public, anon, authenticated;
grant select on horsegpt.ancestor_stubs to authenticated;

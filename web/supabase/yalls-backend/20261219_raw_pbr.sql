-- Add-only (Dec 19 2026): PBR tables (raw.pbr_result_rows raw.pbr_events), made by scripts/loaders/pbr/load.py.
-- Each row has source_url, pulled_at, row_uuid. Undo: UNDO_20261219_raw_pbr.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/pbr/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.pbr_events (
  ems_id int primary key, season text, tour text, tour_name text, label text, heads jsonb, table_count int,
  row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.pbr_result_rows (
  ems_id int not null, tab text not null, row_no int not null, place text, rider text, bull text, score text,
  bull_score text, contractor text, agg_score text, earnings numeric, row_data jsonb, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (ems_id, tab, row_no));

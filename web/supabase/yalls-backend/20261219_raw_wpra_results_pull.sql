-- Add-only (Dec 19 2026): raw.wpra_results_pull, made by scripts/loaders/wpra/load.py
-- (create table if not exists + inserts skipped by row_key). Undo: UNDO_20261219_raw_wpra_results_pull.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/wpra/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.wpra_results_pull (
  row_key text primary key, results_kind text not null, standing_year int not null, month int not null,
  rodeo_id text, rodeo text, rodeo_type text, go_name text, place int, rider_name text, time_or_score text,
  money numeric, line text not null, source_url text not null, pulled_at timestamptz not null);

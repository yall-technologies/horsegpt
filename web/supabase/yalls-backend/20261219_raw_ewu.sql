-- Add-only (Dec 19 2026): raw.ewu_results_files and raw.ewu_results_rows, made by
-- scripts/loaders/ewu/load.py. Undo: UNDO_20261219_raw_ewu.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/ewu/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.ewu_results_files (
  source_url text primary key, year text, file text, page_text text, row_count int, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.ewu_results_rows (
  source_url text not null, row_no int not null, show text, class text, judge text, place int, start_no text,
  rider text, rider_no text, level text, region text, nation text, horse text, horse_no text, sex text, breed text,
  age int, points numeric, score numeric, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (source_url, row_no));

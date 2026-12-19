-- Add-only (Dec 19 2026): APRA tables (raw.apra_results_rows raw.apra_results_files), made by scripts/loaders/apra/load.py.
-- Each row has source_url, pulled_at, row_uuid. Undo: UNDO_20261219_raw_apra.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/apra/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.apra_results_files (
  media_id int primary key, posted_at timestamptz, title text, rodeo text, date_from text, date_to text,
  page_text text, row_count int, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.apra_results_rows (
  media_id int not null, row_no int not null, event text, round int, place int, competitor text, code text,
  mark text, money numeric, bonus numeric, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (media_id, row_no));

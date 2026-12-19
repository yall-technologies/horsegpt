-- Add-only (Dec 19 2026): raw.sgp_events_pull and raw.sgp_runs_pull, made by
-- scripts/loaders/sgp_events/load.py (create table if not exists + inserts that skip loaded rows).
-- Undo: UNDO_20261219_raw_sgp_pull.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/sgp_events/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.sgp_events_pull (
  event_id text primary key, year int, list_date text, event_name text, dates_text text, venue text,
  city_state text, class_count int, source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.sgp_runs_pull (
  event_id text not null, class_id text not null, row_no int not null, class_name text, place text, draw text,
  rider_name text, rider_site_id text, member_number text, horse_name text, horse_site_id text,
  registration_number text, owner_name text, time_raw text, result_code text, earnings numeric,
  source_url text not null, pulled_at timestamptz not null, primary key (event_id, class_id, row_no));

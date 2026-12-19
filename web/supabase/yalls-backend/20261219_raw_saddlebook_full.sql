-- Add-only (Dec 19 2026): raw.saddlebook_full_events and raw.saddlebook_full_runs, made by
-- scripts/loaders/saddlebook/load.py from a pull read in Kinnon's own signed-in Chrome (collect.js).
-- Undo: UNDO_20261219_raw_saddlebook_full.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/saddlebook/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.saddlebook_full_events (
  event_id text primary key, name text, title text, page_text text, links jsonb, course_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.saddlebook_full_runs (
  event_id text not null, course_id text not null, row_no int not null, course_heading text, section text,
  rank text, run_time text, draw text, rider_name text, horse_name text, money text, points text, cells jsonb,
  source_url text not null, pulled_at timestamptz not null, primary key (event_id, course_id, row_no));

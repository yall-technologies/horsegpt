-- Add-only (Dec 19 2026): raw.prca_writeup_results - placings read round by round from the PRCA feed's written
-- results for rodeos with no results grid (first: 5 Canadian co-approved rodeos missing from our data), built by
-- scripts/loaders/prca/writeup.py. Undo: UNDO_20261219_raw_prca_writeup.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/prca/writeup.py), so this file replays
-- on a fresh database.
create table if not exists raw.prca_writeup_results (
  rodeo_id int not null, event text not null, round text not null, row_no int not null, place int, name text not null,
  tie boolean, mark text, money numeric, money_each boolean, line_text text, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (rodeo_id, event, round, row_no));

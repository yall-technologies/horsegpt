-- Add-only (Dec 19 2026): raw.prca_rodeos_pull and raw.prca_runs_pull, made by
-- scripts/loaders/prca/load.py (create table if not exists + inserts that skip loaded rows).
-- Only rodeos not already in prca_db.runs are pulled. Undo: UNDO_20261219_raw_prca_pull.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/prca/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.prca_rodeos_pull (
  rodeo_id int primary key, rodeo_number text, season_year int, name text, city text, state text, venue text,
  start_date date, end_date date, payout numeric, circuit_id int, website text, in_progress boolean, run_count int,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.prca_runs_pull (
  rodeo_id int not null, row_no int not null, event_code text, round_key text, go_round int, contestant_id int,
  contestant_name text, hometown text, team_id int, mark numeric, mark_type text, place numeric, payoff numeric,
  stock_name text, stock_contractor text, ride_timestamp text,
  source_url text not null, pulled_at timestamptz not null, primary key (rodeo_id, row_no));

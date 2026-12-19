-- Add-only (Dec 19 2026): raw.prca_athlete_results and raw.prca_athlete_earnings - each 2026 world-standings
-- contestant's official record from the PRCA feed (athlete endpoint), built by scripts/loaders/prca/athlete.py.
-- Note: the feed tags the 2025 NFR (rodeo 16655) as season 2026 and repeats its rounds; kept as given.
-- Undo: UNDO_20261219_raw_prca_athlete.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/prca/athlete.py), so this file replays
-- on a fresh database.
create table if not exists raw.prca_athlete_results (
  contestant_id int not null, rodeo_result_id bigint not null, kind text not null, rodeo_id int, rodeo_name text,
  city text, state text, start_date date, event_code text, round text, place numeric, score numeric,
  time numeric, payoff numeric, stock text, season_year int, source_url text not null,
  pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (contestant_id, kind, rodeo_result_id));
create table if not exists raw.prca_athlete_earnings (
  contestant_id int not null, season_year int not null, event_code text not null, earnings numeric,
  name text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (contestant_id, season_year, event_code));

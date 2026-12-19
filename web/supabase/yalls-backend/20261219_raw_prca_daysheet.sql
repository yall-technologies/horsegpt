-- Add-only (Dec 19 2026): raw.prca_daysheet_pull (entries: draw, contestant, hometown, performance) and
-- raw.prca_summary_results_pull (placings written in the feed summary when there is no results grid),
-- made by scripts/loaders/prca/daysheet.py. Undo: UNDO_20261219_raw_prca_daysheet.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/prca/daysheet.py), so this file replays
-- on a fresh database.
create table if not exists raw.prca_daysheet_pull (
  entry_id bigint primary key, rodeo_id int not null, event_code text, event_name text, go_round int,
  performance text, session_start text, go_position int, contestant_id int, contestant_number int, name text,
  hometown text, team_id int, has_turnout boolean, stock_name text,
  source_url text not null, pulled_at timestamptz not null);
create table if not exists raw.prca_summary_results_pull (
  rodeo_id int not null, event_name text not null, place int not null, name_text text not null, mark numeric,
  money numeric, source_url text not null, pulled_at timestamptz not null,
  primary key (rodeo_id, event_name, name_text));

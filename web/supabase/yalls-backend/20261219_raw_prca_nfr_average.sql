-- Add-only (Dec 19 2026): raw.prca_nfr_average_pull, made by scripts/loaders/prca/nfr_average.py
-- (the NFR average lines from the feed summary when the grid has no GoRound 555 yet).
-- Undo: UNDO_20261219_raw_prca_nfr_average.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/prca/nfr_average.py), so this file replays
-- on a fresh database.
create table if not exists raw.prca_nfr_average_pull (
  rodeo_id int not null, event_code text not null, place int not null, name_text text not null, contestant_id int,
  mark numeric, head_count text, money numeric, source_id text, source_url text not null,
  pulled_at timestamptz not null,
  primary key (rodeo_id, event_code, name_text));

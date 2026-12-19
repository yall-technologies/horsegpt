-- Add-only (Dec 19 2026): NBHA's public results index (scripts/loaders/nbha/pull_show_index.py).
-- One row per show with its results link (results themselves sit on SaddleBook). Undo: UNDO_20261219_raw_nbha_show_index.sql.
create table raw.nbha_show_index (
  show_name text primary key,
  show_year int not null,
  dates text,
  place text,
  total_payout numeric,
  results_url text,
  source_url text not null,
  pulled_at timestamptz not null
);

-- Add-only (Dec 19 2026): raw.cpra_cfr_summary - Canadian Finals Rodeo summary rows (season, CFR round, aggregate
-- and total money per contestant) from the CFR results PDFs, built by scripts/loaders/cpra/cfr.py.
-- Undo: UNDO_20261219_raw_cpra_cfr.sql.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/cpra/cfr.py), so this file replays
-- on a fresh database.
create table if not exists raw.cpra_cfr_summary (
  post_id int not null, pdf text not null, row_no int not null, event text, back_no text, contestant text,
  hometown text, marks text, aggregate text, season_money numeric, round_money numeric, agg_money numeric,
  total_money numeric, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid(), primary key (pdf, row_no));

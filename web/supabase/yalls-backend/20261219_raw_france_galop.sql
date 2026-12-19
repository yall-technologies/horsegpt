-- Dec 19 2026: France Galop reader is live. Sets client_module so the hourly runner pulls it when due.
-- Undo: UNDO_20261219_raw_france_galop.sql. Tables made by scripts/loaders/france_galop/load.py.
-- Tables as the loader creates them (same text as CREATE in scripts/loaders/france_galop/load.py), so this file replays
-- on a fresh database.
create table if not exists raw.france_galop_races (
  race_url text primary key, race_date text, venue text, race_name text, row_count int, page_text text,
  meeting_url text, source_url text not null, pulled_at timestamptz not null,
  row_uuid uuid not null default gen_random_uuid());
create table if not exists raw.france_galop_results (
  race_url text not null, row_no int not null, place text, horse text, number text, sire_dam text, margin text,
  owner text, trainer text, jockey text, weight text, prize text, breeders text, row_data jsonb,
  source_url text not null, pulled_at timestamptz not null, row_uuid uuid not null default gen_random_uuid(),
  primary key (race_url, row_no));
update pipeline.sources set client_module = 'france_galop' where slug = 'france_galop';

-- Dec 19 2026: raw.france_galop_races / raw.france_galop_results had no source_url (quality check 0%).
-- Adds the column to both tables and fills it with the race page each row came from (race_url).
-- Only these two tables, made today by scripts/loaders/france_galop/load.py. Undo: UNDO_20261219_raw_france_galop_source_url.sql.
alter table raw.france_galop_races add column if not exists source_url text;
alter table raw.france_galop_results add column if not exists source_url text;
update raw.france_galop_races set source_url = race_url where source_url is null;
update raw.france_galop_results set source_url = race_url where source_url is null;
alter table raw.france_galop_races alter column source_url set not null;
alter table raw.france_galop_results alter column source_url set not null;

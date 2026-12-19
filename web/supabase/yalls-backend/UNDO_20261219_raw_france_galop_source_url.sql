-- Undo for 20261219_raw_france_galop_source_url.sql (race_url keeps the same value).
alter table raw.france_galop_results drop column if exists source_url;
alter table raw.france_galop_races drop column if exists source_url;

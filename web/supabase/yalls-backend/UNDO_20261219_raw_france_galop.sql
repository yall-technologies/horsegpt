-- Undo for 20261219_raw_france_galop.sql.
update pipeline.sources set client_module = null where slug = 'france_galop';
drop table if exists raw.france_galop_results;
drop table if exists raw.france_galop_races;

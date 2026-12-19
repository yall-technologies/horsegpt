-- Undo for 20261219_raw_apra.sql: drops only the tables that load made.
drop table if exists raw.apra_results_rows, raw.apra_results_files;

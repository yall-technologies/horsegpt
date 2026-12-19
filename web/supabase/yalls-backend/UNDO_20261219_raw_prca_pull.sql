-- Undo for 20261219_raw_prca_pull.sql: drops only the two tables that load made.
drop table if exists raw.prca_runs_pull;
drop table if exists raw.prca_rodeos_pull;

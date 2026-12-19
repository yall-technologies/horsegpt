-- Undo for 20261219_raw_sgp_pull.sql: drops only the two tables that load made.
drop table if exists raw.sgp_runs_pull;
drop table if exists raw.sgp_events_pull;

-- Undo for 20261219_raw_saddlebook_full.sql: drops only the two tables that load made.
drop table if exists raw.saddlebook_full_runs;
drop table if exists raw.saddlebook_full_events;

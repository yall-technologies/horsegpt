-- Undo for 20261219_raw_prca_daysheet.sql: drops only the two tables that load made.
drop table if exists raw.prca_summary_results_pull;
drop table if exists raw.prca_daysheet_pull;

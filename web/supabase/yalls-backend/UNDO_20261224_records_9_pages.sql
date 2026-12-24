-- Undo of 20261224_records_9_pages.sql: puts every run back as it was, then drops the tables that held the pages.
begin;
set local statement_timeout = 0;
select records.undo_run_fixes('ebr'), records.undo_run_fixes('bbr');
drop function records.undo_run_fixes(text);
drop function records.apply_run_fixes(text);
drop function records.write_runs(text, boolean);
drop function records.plan_run_fixes(text);
drop view records.held_runs;
drop function records.barrel_key(text);
drop table records.run_fixes;
alter table barrel_db.results drop column division, drop column go_round, drop column horse_points;
drop table raw.result_page_rows;
drop table raw.result_pages;
commit;

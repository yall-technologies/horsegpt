-- Undo of 20261225_records_26_arena_377.sql: every run gets its old time, place and pay back. Before the undo of records_25.
begin;
set local statement_timeout = 0;
select records.undo_run_fixes('sheet_377'), records.undo_run_fixes('sheet_377_side');
select horsegpt_read.count_events(array(select distinct f.page_id from records.run_fixes f where f.source in ('sheet_377', 'sheet_377_side')));
delete from records.run_fixes where source in ('sheet_377', 'sheet_377_side');
select records.read_low_times();
commit;

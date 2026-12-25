-- Undo of 20261224_records_10_new_runs.sql: takes back the runs it added, puts the counts back, then drops its tables. Before the undo of records_9.
begin;
set local statement_timeout = 0;
select records.undo_new_runs('ebr'), records.undo_new_runs('bbr');
select records.undo_recount();
drop function records.undo_recount();
drop function records.undo_new_runs(text);
drop function records.recount_names();
drop function records.add_new_runs(text);
drop function records.plan_new_runs(text);
delete from records.settings where key = 'new_runs_unpaired_most';
drop table records.name_counts;
drop table records.run_adds;
commit;

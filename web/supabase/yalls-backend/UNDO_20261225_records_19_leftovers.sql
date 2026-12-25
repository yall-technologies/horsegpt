-- Undo of 20261225_records_19_leftovers.sql: the view and the readers go back to exactly what they were. Before the undo of records_18 to 9.
begin;
set local statement_timeout = 0;
do $do$
declare b text; rows_fn text := pg_get_functiondef('horsegpt_read.names_event_rows(text)'::regprocedure);
begin
  for b in select body from records.fn_before where fn like '19 %(%' loop execute b; end loop;
  -- a view cannot lose a column in place, and this one function answers with its rows
  drop function horsegpt_read.names_event_rows(text);
  drop view barrel_db.results_money;
  execute 'create view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '19 barrel_db.results_money');
  execute rows_fn;
end $do$;
revoke all on function horsegpt_read.names_event_rows(text) from public, anon, authenticated;
delete from records.fn_before where fn like '19 %';
drop function records.read_low_times();
drop table records.low_times;
delete from records.settings where key like 'low_time%';
commit;

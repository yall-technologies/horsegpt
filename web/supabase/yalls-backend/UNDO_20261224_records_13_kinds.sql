-- Undo of 20261224_records_13_kinds.sql: the readers and the view go back to exactly what they were. Run records.undo_recount() first if the lists were
-- counted again. Before the undo of records_12, 11, 10 and 9.
begin;
set local statement_timeout = 0;
do $do$
declare b text; f text; rows_fn text := pg_get_functiondef('horsegpt_read.names_event_rows(text)'::regprocedure);
begin
  for f, b in select fn, body from records.fn_before where fn like '13 %(%' loop execute b; end loop;
  -- a view cannot lose columns in place, and this one function answers with its rows
  drop function horsegpt_read.names_event_rows(text);
  drop view barrel_db.results_money;
  execute 'create view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = '13 barrel_db.results_money');
  execute rows_fn;
end $do$;
revoke all on function horsegpt_read.names_event_rows(text) from public, anon, authenticated;
delete from records.fn_before where fn like '13 %';
drop function records.edit_fn(text, text[], text);
commit;

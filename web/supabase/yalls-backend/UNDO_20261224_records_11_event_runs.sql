-- Undo of 20261224_records_11_event_runs.sql: the event page's function, the row reader and the view go back to exactly what they were.
-- Before the undo of records_10 and records_9.
begin;
set local statement_timeout = 0;
drop function public.horsegpt_event_runs(text, text, text, integer, integer);
drop function horsegpt_read.names_event_rows(text);
drop view barrel_db.results_money;
do $do$
declare b text;
begin
  execute 'create view barrel_db.results_money with (security_invoker = true) as ' || (select body from records.fn_before where fn = 'barrel_db.results_money');
  for b in select body from records.fn_before where fn like '%(%' loop execute b; end loop;
end $do$;
revoke all on function horsegpt_read.names_event_rows(text) from public, anon, authenticated;
drop table records.fn_before;
commit;

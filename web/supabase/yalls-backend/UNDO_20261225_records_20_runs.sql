-- Undo of 20261225_records_20_runs.sql. Before the undo of records_19.
begin;
set local statement_timeout = 0;
do $do$ declare b text; begin
  for b in select body from records.fn_before where fn like '20 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '20 %';
drop function public.horsegpt_run_counts(text, text, text, text[]);
drop function records.read_name_runs();
drop table records.name_runs;
commit;

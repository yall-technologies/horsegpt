-- Undo of 20261225_records_30_no_time.sql: a run without a time says "Ran" again. Before the undo of records_29.
begin;
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '30 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '30 %';
drop table records.did_not_count, records.no_places;
commit;

-- Undo of 20261225_records_32_scored_sports.sql: a bull riding score stands in the time again. Before the undo of records_31.
begin;
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '32 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '32 %';
drop table records.scored_sports;
commit;

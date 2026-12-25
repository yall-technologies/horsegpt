-- Undo of 20261225_records_33_more_sites.sql: what the three sites added goes, the pulled lines stay in raw. Before the undo of records_32.
begin;
set local statement_timeout = 0;
select records.take_back_pulled(array['ebarrelracing', 'better_barrel_races', 'stockyard']);
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '33 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '33 %';
delete from records.pull_readers where source in ('ebarrelracing', 'better_barrel_races', 'stockyard');
drop function records.pulled_ebarrelracing(), records.pulled_better_barrel_races(), records.pulled_stockyard(), records.hold_twins(), records.take_back_pulled(text[]);
alter table records.pull_readers drop column goes_first;
delete from records.settings where key in ('twin_pay_apart', 'twin_runs', 'twin_days', 'twin_undated_runs', 'twin_undated_share', 'undated_wait_days');
commit;

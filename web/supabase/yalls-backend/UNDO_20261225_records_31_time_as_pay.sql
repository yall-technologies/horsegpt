-- Undo of 20261225_records_31_time_as_pay.sql: the times stand in the pay column again. Before the undo of records_30.
begin;
set local statement_timeout = 0;
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.run_fixes f on f.run_uuid = r.row_uuid and f.source = 'time_as_pay'
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where k.k <> '';
select records.undo_run_fixes('time_as_pay');
delete from records.run_fixes where source = 'time_as_pay';
select records.recount_touched();
select horsegpt_read.count_events(array['ebr-18959', 'ebr-3767']);
select records.read_name_runs();
select records.read_pages();
commit;

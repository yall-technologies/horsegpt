-- Undo of 20261225_records_31_time_as_pay.sql: the times stand in the pay column again. Before the undo of records_30.
begin;
set local statement_timeout = 0;
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.second_fixes f on f.run_uuid = r.row_uuid
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where k.k <> '';
update barrel_db.results r set time_sec = x.time_sec, time_raw = x.time_raw, payout = x.payout
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.old) x where f.run_uuid = r.row_uuid;
drop table records.second_fixes;
select records.recount_touched();
select horsegpt_read.count_events(array['ebr-18959', 'ebr-3767']);
select records.read_name_runs();
select records.read_pages();
commit;

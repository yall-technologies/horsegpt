-- Two eBarrelRacing classes have their times in the pay column. The offices typed them there: the source pages print it that way too (read Dec 25 2026).
-- So 43 lines "won" $12,916.62 that nobody was paid. The clock goes back to the time; what they were paid, if anything, is not on the sheet.
-- Old values are kept in records.run_fixes. Runs after 20261225_records_30_no_time.sql, inside one transaction. Undo: UNDO_20261225_records_31_time_as_pay.sql.
set local statement_timeout = 0;

insert into records.run_fixes (run_uuid, source, page_id, seq, how, old, new)
select r.row_uuid, 'time_as_pay', r.source_event_id, row_number() over (partition by r.source_event_id order by r.source_result_id, r.row_uuid), 'columns were off',
  jsonb_build_object('time_sec', r.time_sec, 'time_raw', r.time_raw, 'payout', r.payout),
  jsonb_build_object('time_sec', r.payout, 'time_raw', r.payout::text, 'payout', null)
from barrel_db.results r
where r.source_platform = 'eBarrelRacing' and (r.source_event_id, r.class_name) in (('ebr-18959', 'Poles'), ('ebr-3767', 'Y.C.')) and r.payout > 0 and coalesce(r.time_sec, 0) = 0;

select records.apply_run_fixes('time_as_pay');
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.run_fixes f on f.run_uuid = r.row_uuid and f.source = 'time_as_pay'
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where k.k <> '';
-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t
  where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.recount_touched();
select horsegpt_read.count_events(array['ebr-18959', 'ebr-3767']);
select records.read_name_runs();
select records.read_pages();

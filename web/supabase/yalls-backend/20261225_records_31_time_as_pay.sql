-- Two eBarrelRacing classes have their times in the pay column. The offices typed them there: the source pages print it that way too (read Dec 25 2026).
-- So 43 lines "won" $12,916.62 that nobody was paid. The clock goes back to the time; what they were paid, if anything, is not on the sheet.
-- The Y.C. lines were already mended once from their own page (records.run_fixes keeps one mend for a run), so this second mend keeps its old values
-- in records.second_fixes. Runs after 20261225_records_30_no_time.sql, inside one transaction. Undo: UNDO_20261225_records_31_time_as_pay.sql.
set local statement_timeout = 0;

create table records.second_fixes (run_uuid uuid primary key, source text not null, old jsonb not null, new jsonb not null, applied_at timestamptz not null default now());
comment on table records.second_fixes is 'Runs mended by hand after their page was read, each with the values before and after. Undone before the mends in records.run_fixes.';
alter table records.second_fixes enable row level security;
revoke all on records.second_fixes from public, anon, authenticated;

insert into records.second_fixes (run_uuid, source, old, new)
select r.row_uuid, 'time_as_pay', jsonb_build_object('time_sec', r.time_sec, 'time_raw', r.time_raw, 'payout', r.payout),
  jsonb_build_object('time_sec', r.payout, 'time_raw', r.payout::text, 'payout', null)
from barrel_db.results r
where r.source_platform = 'eBarrelRacing' and (r.source_event_id, r.class_name) in (('ebr-18959', 'Poles'), ('ebr-3767', 'Y.C.')) and r.payout > 0 and coalesce(r.time_sec, 0) = 0;
update barrel_db.results r set time_sec = x.time_sec, time_raw = x.time_raw, payout = x.payout
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.new) x where f.run_uuid = r.row_uuid;

create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r join records.second_fixes f on f.run_uuid = r.row_uuid
  cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k) where k.k <> '';
-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t
  where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.recount_touched();
select horsegpt_read.count_events(array['ebr-18959', 'ebr-3767']);
select records.read_name_runs();
select records.read_pages();

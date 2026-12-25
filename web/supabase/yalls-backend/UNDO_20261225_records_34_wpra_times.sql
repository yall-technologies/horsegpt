-- Undo of 20261225_records_34_wpra_times.sql: WPRA's clocks and go-rounds are only text in our raw lines again. Before the undo of records_32
-- (and of 33, if 33 ran after it).
begin;
set local statement_timeout = 0;
set local work_mem = '256MB';
create temp table moved on commit drop as select distinct r.source_event_id ref from records.wpra_copies c join barrel_db.results r on r.row_uuid = c.run_uuid;
create temp table touched on commit drop as select distinct k.kind, k.k from barrel_db.results r cross join lateral (values ('rider', r.rider_key), ('horse', r.horse_key)) k(kind, k)
  where k.k <> '' and (r.row_uuid in (select run_uuid from records.wpra_copies) or r.row_uuid in (select run_uuid from records.second_fixes where source in ('wpra_two_names', 'wpra_rounds')));
do $do$
declare b text;
begin
  for b in select body from records.fn_before where fn like '34 %' loop execute b; end loop;
end $do$;
delete from records.fn_before where fn like '34 %';
drop function horsegpt_read.one_page(text, text);
drop index horsegpt_read.ent_event_second_wpra;

update barrel_db.results r set dup_reason = null from records.wpra_copies c where c.run_uuid = r.row_uuid;
update barrel_db.results r set time_sec = case when l.time_sec is null then r.time_sec end, go_round = case when l.go_round is null then r.go_round end from records.wpra_lines l where l.run_uuid = r.row_uuid;
update barrel_db.results r set time_sec = (f.old ->> 'time_sec')::numeric, time_raw = f.old ->> 'time_raw', payout = (f.old ->> 'payout')::numeric, dup_reason = f.old ->> 'dup_reason'
from records.second_fixes f where f.source = 'wpra_two_names' and f.run_uuid = r.row_uuid;
update barrel_db.results r set dup_reason = f.old ->> 'dup_reason' from records.second_fixes f where f.source = 'wpra_rounds' and f.run_uuid = r.row_uuid;
delete from records.second_fixes where source in ('wpra_two_names', 'wpra_rounds');
drop table records.wpra_lines, records.wpra_copies;
delete from records.settings where key = 'wpra_time_most';

select records.recount_touched();
select horsegpt_read.count_events(array(select ref from pg_temp.moved));
select records.read_classes();
select horsegpt_read.names_events();
commit;

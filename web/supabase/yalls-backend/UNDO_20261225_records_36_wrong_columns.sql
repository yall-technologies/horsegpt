-- Undo of 20261225_records_36_wrong_columns.sql: the words stand where the office printed them again. Before the undo of records_35.
begin;
set local statement_timeout = 0;
create temp table since on commit drop as select min(applied_at) at from records.second_fixes where source = 'wrong_columns';
create temp table touched on commit drop as select distinct k.kind, k.k from records.second_fixes f
  cross join lateral (values ('rider', f.old ->> 'rider_key'), ('rider', f.new ->> 'rider_key'), ('horse', f.old ->> 'horse_key'), ('horse', f.new ->> 'horse_key')) k(kind, k) where f.source = 'wrong_columns' and k.k <> '';
update barrel_db.results r set rider_name = x.rider_name, rider_key = x.rider_key, horse_name = x.horse_name, horse_key = x.horse_key, class_name = x.class_name, division = x.division, place = x.place,
  time_raw = x.time_raw, time_sec = x.time_sec, payout = x.payout
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.old) x where f.source = 'wrong_columns' and f.run_uuid = r.row_uuid;
create temp table refs on commit drop as select distinct r.source_event_id ref from barrel_db.results r join records.second_fixes f on f.run_uuid = r.row_uuid where f.source = 'wrong_columns';
delete from records.second_fixes where source = 'wrong_columns';

insert into barrel_db.riders select x.* from records.gone_names g cross join lateral jsonb_populate_record(null::barrel_db.riders, g.line) x where g.kind = 'rider'
  and not exists (select 1 from barrel_db.riders p where p.rider_key = g.name_key);
insert into barrel_db.horses select x.* from records.gone_names g cross join lateral jsonb_populate_record(null::barrel_db.horses, g.line) x where g.kind = 'horse'
  and not exists (select 1 from barrel_db.horses h where h.horse_key = g.name_key);
delete from horsegpt_read.ent_person p using records.gone_pages g where g.kind = 'rider' and p.slug = g.slug;
delete from horsegpt_read.ent_horse h using records.gone_pages g where g.kind = 'horse' and h.slug = g.slug;
insert into horsegpt_read.ent_person select x.* from records.gone_pages g cross join lateral jsonb_populate_record(null::horsegpt_read.ent_person, g.page) x where g.kind = 'rider';
insert into horsegpt_read.ent_horse select x.* from records.gone_pages g cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse, g.page) x where g.kind = 'horse';
insert into horsegpt_read.ent_horse_person select distinct x.* from records.gone_pages g cross join lateral jsonb_array_elements(g.links) l(v) cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse_person, l.v) x
  where not exists (select 1 from horsegpt_read.ent_horse_person o where (o.horse_slug, o.person_slug, o.role) = (x.horse_slug, x.person_slug, x.role));
-- names only the mended lines had
delete from barrel_db.riders p using pg_temp.touched t where t.kind = 'rider' and p.rider_key = t.k and not exists (select 1 from barrel_db.results r where r.rider_key = t.k);
delete from barrel_db.horses h using pg_temp.touched t where t.kind = 'horse' and h.horse_key = t.k and not exists (select 1 from barrel_db.results r where r.horse_key = t.k);
drop table records.gone_pages, records.gone_names;
select records.read_class_names();
select records.recount_touched();
select horsegpt_read.count_events(array(select ref from pg_temp.refs));
select records.read_classes();
select records.drop_new_pages((select at from pg_temp.since));
select horsegpt_read.names_events();
commit;

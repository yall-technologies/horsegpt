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

-- what the file's own reading added to pages that were there
delete from horsegpt_read.ent_horse_person l using records.columns_kept k where k.tbl = 'made_link' and l.role = 'rider' and (l.horse_slug, l.person_slug) = (k.line ->> 'horse_slug', k.line ->> 'person_slug');
delete from records.page_links l using records.columns_kept k where k.tbl = 'made_link' and (l.horse_slug, l.person_slug) = (k.line ->> 'horse_slug', k.line ->> 'person_slug');
delete from records.page_names n using records.columns_kept k where k.tbl = 'made_name' and (n.kind, n.name_key) = (k.line ->> 'kind', k.line ->> 'name_key');
delete from records.page_changes c using records.columns_kept k where k.tbl = 'made_change' and (c.kind, c.slug) = (k.line ->> 'kind', k.line ->> 'slug');
-- every row that went or changed stands as it was
delete from barrel_db.riders o using records.columns_kept k where k.tbl = 'riders' and (o.rider_key)::text = k.line ->> 'rider_key';
insert into barrel_db.riders select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::barrel_db.riders, k.line) x where k.tbl = 'riders';
delete from barrel_db.horses o using records.columns_kept k where k.tbl = 'horses' and (o.horse_key)::text = k.line ->> 'horse_key';
insert into barrel_db.horses select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::barrel_db.horses, k.line) x where k.tbl = 'horses';
delete from horsegpt_read.ent_person o using records.columns_kept k where k.tbl = 'ent_person' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_person select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_person, k.line) x where k.tbl = 'ent_person';
delete from horsegpt_read.ent_horse o using records.columns_kept k where k.tbl = 'ent_horse' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_horse select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse, k.line) x where k.tbl = 'ent_horse';
delete from horsegpt_read.ent_horse_shared o using records.columns_kept k where k.tbl = 'ent_horse_shared' and (o.horse_key)::text = k.line ->> 'horse_key';
insert into horsegpt_read.ent_horse_shared select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse_shared, k.line) x where k.tbl = 'ent_horse_shared';
delete from horsegpt_read.ent_horse_person o using records.columns_kept k where k.tbl = 'ent_horse_person' and (o.horse_slug)::text = k.line ->> 'horse_slug' and (o.person_slug)::text = k.line ->> 'person_slug' and (o.role)::text = k.line ->> 'role';
insert into horsegpt_read.ent_horse_person select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse_person, k.line) x where k.tbl = 'ent_horse_person';
delete from horsegpt_read.ent_maybe_same o using records.columns_kept k where k.tbl = 'ent_maybe_same' and (o.kind)::text = k.line ->> 'kind' and (o.slug_a)::text = k.line ->> 'slug_a' and (o.slug_b)::text = k.line ->> 'slug_b';
insert into horsegpt_read.ent_maybe_same select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_maybe_same, k.line) x where k.tbl = 'ent_maybe_same';
delete from horsegpt_read.ent_pair_proof o using records.columns_kept k where k.tbl = 'ent_pair_proof' and (o.slug_a)::text = k.line ->> 'slug_a' and (o.slug_b)::text = k.line ->> 'slug_b';
insert into horsegpt_read.ent_pair_proof select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_pair_proof, k.line) x where k.tbl = 'ent_pair_proof';
delete from horsegpt_read.ent_part o using records.columns_kept k where k.tbl = 'ent_part' and (o.joint_slug)::text = k.line ->> 'joint_slug' and (o.part_slug)::text = k.line ->> 'part_slug';
insert into horsegpt_read.ent_part select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_part, k.line) x where k.tbl = 'ent_part';
delete from horsegpt_read.ent_join o using records.columns_kept k where k.tbl = 'ent_join' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_join select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_join, k.line) x where k.tbl = 'ent_join';
insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, after, note) select 'joined', k.line ->> 'slug', k.line ->> 'main_slug', 'undo of records_36', k.line, 'the page is back' from records.columns_kept k where k.tbl = 'ent_join';
-- names only the mended lines had
delete from barrel_db.riders p using pg_temp.touched t where t.kind = 'rider' and p.rider_key = t.k and not exists (select 1 from barrel_db.results r where r.rider_key = t.k);
delete from barrel_db.horses h using pg_temp.touched t where t.kind = 'horse' and h.horse_key = t.k and not exists (select 1 from barrel_db.results r where r.horse_key = t.k);
drop table records.columns_kept;
select records.read_class_names();
select records.recount_touched();
select horsegpt_read.count_events(array(select ref from pg_temp.refs));
select records.read_classes();
select records.drop_new_pages((select at from pg_temp.since));
select horsegpt_read.names_events();
commit;

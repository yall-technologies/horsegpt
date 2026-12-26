-- Four more groups of words in the wrong column, found on the live look after records_36:
--   1. ebr-1498, the first goes of the junior and youth classes: horse and rider the wrong way round, and the rider written "LAST, FIRST/ Town, ST (age)": 27 lines.
--      The town goes to its own column. The age goes off the site; records.second_fixes alone keeps the line as it was.
--   2. ABCRA's three "open barrel horse" lists: horse and rider the wrong way round, 89 lines.
--   3. ABCRA's ladies and rookie lists of 2023: a cut-off sum ("$ 25") where the rider or the horse belongs, and "Miss", "Mrs" or "Ms" before a name: 63 lines. The sums were
--      cut at the thousands by the reader, so nothing is made of them.
--   4. The place typed before the horse ("1.Horse Name") at ebr-20, ebr-691 and ebr-697: 383 lines. The number becomes the place where none is given, 367 lines.
-- records_36's steps after its own list of lines are now records.mend_lines, so the next file of this kind only lists its lines. records.columns_kept says which file kept a row.
-- Runs after 20261225_records_36_wrong_columns.sql, inside one transaction. Undo: UNDO_20261226_records_37_swapped_and_numbered.sql.
set local statement_timeout = 0;

alter table records.columns_kept add column source text not null default 'wrong_columns';
comment on column records.columns_kept.source is 'The file that kept the row, as in records.second_fixes.source.';

create function records.mend_lines(p_source text) returns void language plpgsql set search_path to '' as $mend$
-- Takes the temporary table plan (each line as it is, and as it should be: n_rider, n_horse and so on), mends the lines, takes away the names and pages nobody has any more,
-- and counts again. Everything is kept under p_source for records.unmend_lines.
begin
insert into records.second_fixes (run_uuid, source, old, new)
select row_uuid, p_source, jsonb_build_object('rider_name', rider_name, 'rider_key', rider_key, 'horse_name', horse_name, 'horse_key', horse_key, 'class_name', class_name, 'division', division,
    'place', place, 'time_raw', time_raw, 'time_sec', time_sec, 'payout', payout, 'rider_hometown', rider_hometown),
  jsonb_build_object('rider_name', n_rider, 'rider_key', records.barrel_key(n_rider), 'horse_name', n_horse, 'horse_key', records.barrel_key(n_horse), 'class_name', n_class, 'division', n_division,
    'place', n_place, 'time_raw', n_raw, 'time_sec', n_sec, 'payout', n_pay, 'rider_hometown', n_town)
from pg_temp.plan;
update barrel_db.results r set rider_name = x.rider_name, rider_key = x.rider_key, horse_name = x.horse_name, horse_key = x.horse_key, class_name = x.class_name, division = x.division, place = x.place,
  time_raw = x.time_raw, time_sec = x.time_sec, payout = x.payout, rider_hometown = x.rider_hometown
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.new) x where f.source = p_source and f.run_uuid = r.row_uuid;

create temporary table touched on commit drop as select distinct k.kind, k.k from records.second_fixes f
  cross join lateral (values ('rider', f.old ->> 'rider_key'), ('rider', f.new ->> 'rider_key'), ('horse', f.old ->> 'horse_key'), ('horse', f.new ->> 'horse_key')) k(kind, k) where f.source = p_source and k.k <> '';

-- names no line carries any more leave the name lists
create temporary table gone on commit drop as select t.kind, t.k from pg_temp.touched t
  where not exists (select 1 from barrel_db.results r where t.kind = 'rider' and r.rider_key = t.k) and not exists (select 1 from barrel_db.results r where t.kind = 'horse' and r.horse_key = t.k);
insert into records.columns_kept (tbl, line, source) select k.*, p_source from (select 'riders', to_jsonb(p) from barrel_db.riders p join pg_temp.gone g on g.kind = 'rider' and g.k = p.rider_key
  union all select 'horses', to_jsonb(h) from barrel_db.horses h join pg_temp.gone g on g.kind = 'horse' and g.k = h.horse_key) k;
delete from barrel_db.riders p using pg_temp.gone g where g.kind = 'rider' and p.rider_key = g.k;
delete from barrel_db.horses h using pg_temp.gone g where g.kind = 'horse' and h.horse_key = g.k;

-- the pages of the touched names, with what the barrel lines gave them until now. A shared barn name's page keeps its own copy of the page it was ("before")
create temporary table on_a_page on commit drop as select * from records.on_page() union select 'before', s.hub_slug, k.v from horsegpt_read.ent_horse_shared s
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(s.before -> 'sources' -> 'barrel') = 'array' then s.before -> 'sources' -> 'barrel' else '[]' end) k(v);
create index on pg_temp.on_a_page (slug, kind);
analyze pg_temp.on_a_page;
create temporary table hit on commit drop as
select o.kind, o.slug, coalesce(p.sources, h.sources) - 'barrel' = '{}' and bool_and(g.k is not null) and o.kind <> 'before' goes, max(c.class_results) was_n, max(c.money) was_m
from pg_temp.on_a_page o cross join lateral (select case o.kind when 'rider' then 'rider' else 'horse' end list) x
  left join pg_temp.gone g on (g.kind, g.k) = (x.list, o.name_key) left join records.name_runs c on (c.kind, c.name_key) = (x.list, o.name_key)
  left join horsegpt_read.ent_person p on o.kind = 'rider' and p.slug = o.slug left join horsegpt_read.ent_horse h on o.kind <> 'rider' and h.slug = o.slug
where exists (select 1 from pg_temp.on_a_page y join pg_temp.touched t on t.k = y.name_key and t.kind = case y.kind when 'rider' then 'rider' else 'horse' end where (y.kind, y.slug) = (o.kind, o.slug))
group by o.kind, o.slug, p.sources, h.sources;
create temporary table goes on commit drop as select kind, slug from pg_temp.hit where goes;

insert into records.columns_kept (tbl, line, source)
  select k.*, p_source from (select 'ent_person', to_jsonb(p) from horsegpt_read.ent_person p join pg_temp.hit x on x.kind = 'rider' and x.slug = p.slug
  union all select 'ent_horse', to_jsonb(h) from horsegpt_read.ent_horse h join pg_temp.hit x on x.kind = 'horse' and x.slug = h.slug
  union all select 'ent_horse_shared', to_jsonb(s) from horsegpt_read.ent_horse_shared s join pg_temp.hit x on x.kind = 'before' and x.slug = s.hub_slug
  union all select 'ent_horse_person', to_jsonb(l) from horsegpt_read.ent_horse_person l where l.person_slug in (select slug from pg_temp.goes where kind = 'rider') or l.horse_slug in (select slug from pg_temp.goes where kind = 'horse')
  union all select 'ent_maybe_same', to_jsonb(m) from horsegpt_read.ent_maybe_same m where m.kind = 'person' and (m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')) or m.kind = 'horse' and (m.slug_a in (select slug from pg_temp.goes where kind = 'horse') or m.slug_b in (select slug from pg_temp.goes where kind = 'horse'))
  union all select 'ent_pair_proof', to_jsonb(m) from horsegpt_read.ent_pair_proof m where m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')
  union all select 'ent_join', to_jsonb(j) from horsegpt_read.ent_join j where j.slug in (select slug from pg_temp.goes where kind = 'rider') or j.main_slug in (select slug from pg_temp.goes where kind = 'rider') or j.hub_slug in (select slug from pg_temp.goes where kind = 'rider') or j.own_main in (select slug from pg_temp.goes where kind = 'rider')
  union all select 'ent_part', to_jsonb(q) from horsegpt_read.ent_part q where q.joint_slug in (select slug from pg_temp.goes where kind = 'rider') or q.part_slug in (select slug from pg_temp.goes where kind = 'rider')) k;
delete from horsegpt_read.ent_horse_person l where l.person_slug in (select slug from pg_temp.goes where kind = 'rider') or l.horse_slug in (select slug from pg_temp.goes where kind = 'horse');
delete from horsegpt_read.ent_maybe_same m where m.kind = 'person' and (m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')) or m.kind = 'horse' and (m.slug_a in (select slug from pg_temp.goes where kind = 'horse') or m.slug_b in (select slug from pg_temp.goes where kind = 'horse'));
delete from horsegpt_read.ent_pair_proof m where m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider');
delete from horsegpt_read.ent_part q where q.joint_slug in (select slug from pg_temp.goes where kind = 'rider') or q.part_slug in (select slug from pg_temp.goes where kind = 'rider');
delete from horsegpt_read.ent_join j using records.columns_kept c where c.source = p_source and c.tbl = 'ent_join' and j.slug = c.line ->> 'slug';
insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, before, note) select 'dropped', c.line ->> 'slug', c.line ->> 'main_slug', p_source, c.line, 'a page of a name no result carries any more'
  from records.columns_kept c where c.source = p_source and c.tbl = 'ent_join';
delete from horsegpt_read.ent_person p using pg_temp.goes g where g.kind = 'rider' and p.slug = g.slug;
delete from horsegpt_read.ent_horse h using pg_temp.goes g where g.kind = 'horse' and h.slug = g.slug;

-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
perform records.read_class_names();
perform records.recount_touched();
perform horsegpt_read.count_events(array(select distinct source_event_id from pg_temp.plan));
-- the night's own job gives the mended names their pages. What it adds to a page or a link that was there is kept for the undo
create temporary table person_was on commit drop as select slug, results, money, sources from horsegpt_read.ent_person;
create temporary table horse_was on commit drop as select slug, results, money, sources, first_year, last_year from horsegpt_read.ent_horse;
perform records.read_classes();
insert into records.columns_kept (tbl, line, source)
  select k.*, p_source from (select 'ent_person', to_jsonb(p) || to_jsonb(w) from horsegpt_read.ent_person p join pg_temp.person_was w using (slug)
    where p.slug in (select n.slug from records.page_names n where n.kind = 'rider' and n.at = now()) and not exists (select 1 from pg_temp.hit x where x.kind = 'rider' and x.slug = p.slug)
  union all select 'ent_horse', to_jsonb(h) || to_jsonb(w) from horsegpt_read.ent_horse h join pg_temp.horse_was w using (slug)
    where h.slug in (select n.slug from records.page_names n where n.kind = 'horse' and n.at = now()) and not exists (select 1 from pg_temp.hit x where x.kind = 'horse' and x.slug = h.slug)
  union all select 'made_link', to_jsonb(l) from records.page_links l where l.at = now()
  union all select 'made_name', to_jsonb(n) from records.page_names n where n.at = now()
  union all select 'made_change', to_jsonb(c) from records.page_changes c where c.at = now() and not c.made) k;

-- a page with other lists too keeps the larger number each night, so what only the clocks and the moved lines gave it comes off here.
-- A shared name's copy of its old page is no nightly count, so the lines that left the name are taken off it one by one
create temporary table moved on commit drop as select x.k, sum(x.n)::int n, sum(x.m) m from records.second_fixes f cross join lateral (values (f.old ->> 'horse_key', -1, -coalesce((f.old ->> 'payout')::numeric, 0)),
  (f.new ->> 'horse_key', 1, coalesce((f.new ->> 'payout')::numeric, 0))) x(k, n, m) where f.source = p_source and x.k <> '' group by 1;
create temporary table now on commit drop as
select x.kind, x.slug, x.was_n, x.was_m, case when k.keys = '{}' then '{}' else jsonb_build_object('barrel', to_jsonb(k.keys)) end barrel, k.keys = '{}' none, o.n moved_n, o.m moved_m, e.n else_n, e.m else_m,
  greatest(coalesce(b.n, 0), e.n) n, greatest(coalesce(b.m, 0), e.m) m, e.y1, e.y2
from pg_temp.hit x cross join lateral (select case x.kind when 'rider' then 'rider' else 'horse' end list) t
cross join lateral (select p.sources from horsegpt_read.ent_person p where x.kind = 'rider' and p.slug = x.slug union all select h.sources from horsegpt_read.ent_horse h where x.kind = 'horse' and h.slug = x.slug
  union all (select s.before -> 'sources' from horsegpt_read.ent_horse_shared s where x.kind = 'before' and s.hub_slug = x.slug and s.before is not null limit 1)) p
cross join lateral (select array(select v from jsonb_array_elements_text(p.sources -> 'barrel') v where not exists (select 1 from pg_temp.gone g where (g.kind, g.k) = (t.list, v))) keys,
  array(select v::bigint from jsonb_array_elements_text(p.sources -> 'equine') v) ids) k
cross join lateral (select max(c.class_results) n, max(c.money) m from records.name_runs c where c.kind = t.list and c.name_key = any (k.keys)) b
cross join lateral (select count(*)::int n, coalesce(sum(r.payout), 0) m, min(v.year) y1, max(v.year) y2 from (
    select * from equine_db.results where x.kind = 'rider' and rider_id = any (k.ids) union all select * from equine_db.results where x.kind <> 'rider' and horse_id = any (k.ids)) r
  left join equine_db.events v on v.id = r.event_id where r.status::text <> 'rejected' and coalesce(r.row_type, '') not in ('standings', 'aggregate')) e
cross join lateral (select coalesce(sum(m.n), 0)::int n, coalesce(sum(m.m), 0) m from pg_temp.moved m where x.kind = 'before' and m.k in (select s.horse_key from horsegpt_read.ent_horse_shared s where s.hub_slug = x.slug)) o
where not x.goes;
update horsegpt_read.ent_person p set sources = p.sources - 'barrel' || w.barrel, results = case when p.results = w.was_n then w.n else p.results end, money = case when p.money = w.was_m then w.m else p.money end
from pg_temp.now w where w.kind = 'rider' and p.slug = w.slug;
update horsegpt_read.ent_horse h set sources = h.sources - 'barrel' || w.barrel, results = case when h.results = w.was_n then w.n else h.results end, money = case when h.money = w.was_m then w.m else h.money end,
  first_year = case when w.none then w.y1 else h.first_year end, last_year = case when w.none then w.y2 else h.last_year end
from pg_temp.now w where w.kind = 'horse' and h.slug = w.slug and not exists (select 1 from horsegpt_read.ent_horse_shared s where s.is_on and s.hub_slug = h.slug);
update horsegpt_read.ent_horse_shared s set before = s.before || jsonb_build_object('sources', (s.before -> 'sources') - 'barrel' || w.barrel,
  'results', greatest((s.before ->> 'results')::int + w.moved_n, w.else_n), 'money', greatest((s.before ->> 'money')::numeric + w.moved_m, w.else_m))
  || case when w.none then jsonb_build_object('first_year', w.y1, 'last_year', w.y2) else '{}' end
from pg_temp.now w where w.kind = 'before' and s.hub_slug = w.slug and s.before is not null;
perform horsegpt_read.names_events();
end $mend$;
comment on function records.mend_lines(text) is 'Mends result lines listed in the temporary table plan, with their names, pages and counts. For repair files; undone by records.unmend_lines.';

create function records.unmend_lines(p_source text) returns void language plpgsql set search_path to '' as $unmend$
begin
create temp table since on commit drop as select min(applied_at) at from records.second_fixes where source = p_source;
create temp table touched on commit drop as select distinct k.kind, k.k from records.second_fixes f
  cross join lateral (values ('rider', f.old ->> 'rider_key'), ('rider', f.new ->> 'rider_key'), ('horse', f.old ->> 'horse_key'), ('horse', f.new ->> 'horse_key')) k(kind, k) where f.source = p_source and k.k <> '';
update barrel_db.results r set rider_name = x.rider_name, rider_key = x.rider_key, horse_name = x.horse_name, horse_key = x.horse_key, class_name = x.class_name, division = x.division, place = x.place,
  time_raw = x.time_raw, time_sec = x.time_sec, payout = x.payout, rider_hometown = x.rider_hometown
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.old) x where f.source = p_source and f.run_uuid = r.row_uuid;
create temp table refs on commit drop as select distinct r.source_event_id ref from barrel_db.results r join records.second_fixes f on f.run_uuid = r.row_uuid where f.source = p_source;
delete from records.second_fixes where source = p_source;

-- what the file's own reading added to pages that were there
delete from horsegpt_read.ent_horse_person l using records.columns_kept k where k.source = p_source and k.tbl = 'made_link' and l.role = 'rider' and (l.horse_slug, l.person_slug) = (k.line ->> 'horse_slug', k.line ->> 'person_slug');
delete from records.page_links l using records.columns_kept k where k.source = p_source and k.tbl = 'made_link' and (l.horse_slug, l.person_slug) = (k.line ->> 'horse_slug', k.line ->> 'person_slug');
delete from records.page_names n using records.columns_kept k where k.source = p_source and k.tbl = 'made_name' and (n.kind, n.name_key) = (k.line ->> 'kind', k.line ->> 'name_key');
delete from records.page_changes c using records.columns_kept k where k.source = p_source and k.tbl = 'made_change' and (c.kind, c.slug) = (k.line ->> 'kind', k.line ->> 'slug');
-- every row that went or changed stands as it was
delete from barrel_db.riders o using records.columns_kept k where k.source = p_source and k.tbl = 'riders' and (o.rider_key)::text = k.line ->> 'rider_key';
insert into barrel_db.riders select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::barrel_db.riders, k.line) x where k.source = p_source and k.tbl = 'riders';
delete from barrel_db.horses o using records.columns_kept k where k.source = p_source and k.tbl = 'horses' and (o.horse_key)::text = k.line ->> 'horse_key';
insert into barrel_db.horses select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::barrel_db.horses, k.line) x where k.source = p_source and k.tbl = 'horses';
delete from horsegpt_read.ent_person o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_person' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_person select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_person, k.line) x where k.source = p_source and k.tbl = 'ent_person';
delete from horsegpt_read.ent_horse o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_horse' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_horse select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse, k.line) x where k.source = p_source and k.tbl = 'ent_horse';
delete from horsegpt_read.ent_horse_shared o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_horse_shared' and (o.horse_key)::text = k.line ->> 'horse_key';
insert into horsegpt_read.ent_horse_shared select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse_shared, k.line) x where k.source = p_source and k.tbl = 'ent_horse_shared';
delete from horsegpt_read.ent_horse_person o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_horse_person' and (o.horse_slug)::text = k.line ->> 'horse_slug' and (o.person_slug)::text = k.line ->> 'person_slug' and (o.role)::text = k.line ->> 'role';
insert into horsegpt_read.ent_horse_person select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_horse_person, k.line) x where k.source = p_source and k.tbl = 'ent_horse_person';
delete from horsegpt_read.ent_maybe_same o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_maybe_same' and (o.kind)::text = k.line ->> 'kind' and (o.slug_a)::text = k.line ->> 'slug_a' and (o.slug_b)::text = k.line ->> 'slug_b';
insert into horsegpt_read.ent_maybe_same select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_maybe_same, k.line) x where k.source = p_source and k.tbl = 'ent_maybe_same';
delete from horsegpt_read.ent_pair_proof o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_pair_proof' and (o.slug_a)::text = k.line ->> 'slug_a' and (o.slug_b)::text = k.line ->> 'slug_b';
insert into horsegpt_read.ent_pair_proof select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_pair_proof, k.line) x where k.source = p_source and k.tbl = 'ent_pair_proof';
delete from horsegpt_read.ent_part o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_part' and (o.joint_slug)::text = k.line ->> 'joint_slug' and (o.part_slug)::text = k.line ->> 'part_slug';
insert into horsegpt_read.ent_part select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_part, k.line) x where k.source = p_source and k.tbl = 'ent_part';
delete from horsegpt_read.ent_join o using records.columns_kept k where k.source = p_source and k.tbl = 'ent_join' and (o.slug)::text = k.line ->> 'slug';
insert into horsegpt_read.ent_join select x.* from records.columns_kept k cross join lateral jsonb_populate_record(null::horsegpt_read.ent_join, k.line) x where k.source = p_source and k.tbl = 'ent_join';
insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, after, note) select 'joined', k.line ->> 'slug', k.line ->> 'main_slug', 'undo of ' || p_source, k.line, 'the page is back' from records.columns_kept k where k.source = p_source and k.tbl = 'ent_join';
-- names only the mended lines had
delete from barrel_db.riders p using pg_temp.touched t where t.kind = 'rider' and p.rider_key = t.k and not exists (select 1 from barrel_db.results r where r.rider_key = t.k);
delete from barrel_db.horses h using pg_temp.touched t where t.kind = 'horse' and h.horse_key = t.k and not exists (select 1 from barrel_db.results r where r.horse_key = t.k);
delete from records.columns_kept where source = p_source;
perform records.read_class_names();
perform records.recount_touched();
perform horsegpt_read.count_events(array(select ref from pg_temp.refs));
perform records.read_classes();
perform records.drop_new_pages((select at from pg_temp.since));
perform horsegpt_read.names_events();
end $unmend$;
comment on function records.unmend_lines(text) is 'Puts back what records.mend_lines changed under this name.';
revoke all on function records.mend_lines(text), records.unmend_lines(text) from public, anon, authenticated, service_role;

create temp table plan on commit drop as
with line as (
  select r.*, (r.source_platform, r.source_event_id) = ('eBarrelRacing', 'ebr-1498') and r.class_name in ('Jr. 1st Go', 'Youth 1st Go') last_first,
    r.source_platform = 'ABCRA' and r.class_name = 'OPEN BARREL HORSE' swapped,
    r.source_platform = 'ABCRA' and r.class_name in ('LADIES BARREL', 'ROOKIE BARREL') and (r.rider_name ~ '^\s*\$' or r.horse_name ~ '^\s*\$' or r.rider_name ~* '^(miss|mrs|ms|mr)\s') untidy,
    case when r.source_platform = 'eBarrelRacing' and r.source_event_id in ('ebr-20', 'ebr-691', 'ebr-697') then regexp_match(r.horse_name, '^\s*([0-9]+)\.\s*([A-Za-z].*)$') end numbered,
    regexp_match(r.horse_name, '^\s*([^,/]+?)\s*,\s*([^,/]+?)\s*/\s*(.+?)\s*(\([0-9]+\))?\s*$') person
  from barrel_db.results r where r.source_platform in ('eBarrelRacing', 'ABCRA'))
select l.row_uuid, l.rider_name, l.horse_name, l.class_name, l.division, l.place, l.time_raw, l.time_sec, l.payout, l.rider_hometown, l.rider_key, l.horse_key, l.source_event_id,
  case when last_first then person[2] || ' ' || person[1] when swapped then l.horse_name
    when untidy then btrim(regexp_replace(case when l.rider_name ~ '^\s*\$' then l.horse_name else l.rider_name end, '^(miss|mrs|ms|mr)\s+', '', 'i')) else l.rider_name end n_rider,
  case when last_first or swapped then l.rider_name when untidy then case when l.rider_name ~ '^\s*\$' or l.horse_name ~ '^\s*\$' then null else l.horse_name end
    when numbered is not null then numbered[2] else l.horse_name end n_horse,
  l.class_name n_class, l.division n_division, coalesce(l.place, numbered[1]) n_place, l.time_raw n_raw, l.time_sec n_sec, l.payout n_pay,
  case when last_first then person[3] else l.rider_hometown end n_town
from line l where last_first and person is not null or swapped or untidy or numbered is not null;

select records.mend_lines('swapped_and_numbered');

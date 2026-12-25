-- Lines whose words stand in the wrong column, as the office printed them. Each group was found by looking the names up: a "rider" we know only as a horse
-- beside a "horse" we know as a rider, or a name where a time should be.
--   1. Horse and rider the wrong way round: 153 lines at ebr-13294, ebr-1498 and SaddleBook's 2028 (Stallion Owners Payout, Maturity).
--   2. ebr-10669, AVERAGE: first and last name in two columns, so the horse stood under time and the time under pay: 104 lines, $2,343.77 nobody won.
--   3. The place typed before the name ("1. Rider Name"): 294 lines at five shows. The number becomes the place where none is given.
--   4. The class printed under the division ("Fut. Trials 1D"), eBarrelRacing pages with no class column: about 900 lines at seven shows.
-- Names that no line carries any more ("1. Rider Name", a horse listed as a person) leave the site: 538 pages go, with their horse and rider links, the open
-- questions whether they are somebody else, and their joins. A page that also stands in another list (5) stays, without the barrel name. A clock that counted as
-- money goes off every such page too. records.columns_kept holds each row as it was, for the undo.
-- A horse of a shared barn name ("Shug") gets its riders right on the next night's names run, as always.
-- Runs after 20261225_records_35_time_words.sql, inside one transaction. Undo: UNDO_20261225_records_36_wrong_columns.sql.
set local statement_timeout = 0;

create table records.columns_kept (tbl text not null, line jsonb not null);
comment on table records.columns_kept is 'Pages, names, links, joins and questions that records_36 took off or changed, each row as it was. For the undo.';
alter table records.columns_kept enable row level security;
revoke all on records.columns_kept from public, anon, authenticated;

create temp table plan on commit drop as
with line as (
  select r.*, (r.source_event_id, coalesce(r.class_name, '')) in (values ('ebr-13294', 'Futurity'), ('ebr-13294', 'Futurity Rider'), ('ebr-1498', 'Derby Short Go'), ('ebr-1498', 'Jr. Short Go'), ('ebr-1498', 'Youth Short Go'), ('ebr-1498', ''))
      or (r.source_event_id, r.class_name, r.division) = ('ebr-13294', 'Futurity Average', 'NT')
      or (r.source_platform, r.source_event_id) = ('SaddleBook', '2028') and r.class_name like 'Colorado Classic Stallion Owners Payout - Maturity%' swapped,
    (r.source_event_id, r.class_name) = ('ebr-10669', 'AVERAGE') is true shifted,
    regexp_match(r.rider_name, '^\s*([0-9]+)\.\s*([A-Za-z].*)$') numbered,
    case when r.class_name is null and r.division ~ '[A-Za-z]{2}' and upper(btrim(r.division)) not in (select n.division from records.never_ran n union all select d.division from records.did_not_count d)
      then regexp_match(btrim(r.division), '^(.*?)\s*([1-6]D)?$') end under_division
  from barrel_db.results r where r.source_platform = 'eBarrelRacing' or (r.source_platform, r.source_event_id) = ('SaddleBook', '2028'))
select l.row_uuid, l.rider_name, l.horse_name, l.class_name, l.division, l.place, l.time_raw, l.time_sec, l.payout, l.rider_key, l.horse_key, l.source_event_id,
  case when swapped then l.horse_name when shifted then btrim(concat_ws(' ', l.rider_name, l.horse_name)) else coalesce(numbered[2], l.rider_name) end n_rider,
  case when swapped then l.rider_name when shifted then l.time_raw else l.horse_name end n_horse,
  case when under_division is not null then under_division[1] when swapped and l.class_name is null then 'Youth Short Go' else l.class_name end n_class,
  case when under_division is not null then under_division[2] else l.division end n_division,
  coalesce(l.place, numbered[1]) n_place,
  case when shifted then nullif(l.payout, 0)::text else l.time_raw end n_raw, case when shifted then nullif(l.payout, 0) else l.time_sec end n_sec, case when shifted then null else l.payout end n_pay
from line l where swapped or shifted or numbered is not null or under_division is not null;

insert into records.second_fixes (run_uuid, source, old, new)
select row_uuid, 'wrong_columns', jsonb_build_object('rider_name', rider_name, 'rider_key', rider_key, 'horse_name', horse_name, 'horse_key', horse_key, 'class_name', class_name, 'division', division,
    'place', place, 'time_raw', time_raw, 'time_sec', time_sec, 'payout', payout),
  jsonb_build_object('rider_name', n_rider, 'rider_key', records.barrel_key(n_rider), 'horse_name', n_horse, 'horse_key', records.barrel_key(n_horse), 'class_name', n_class, 'division', n_division,
    'place', n_place, 'time_raw', n_raw, 'time_sec', n_sec, 'payout', n_pay)
from pg_temp.plan;
update barrel_db.results r set rider_name = x.rider_name, rider_key = x.rider_key, horse_name = x.horse_name, horse_key = x.horse_key, class_name = x.class_name, division = x.division, place = x.place,
  time_raw = x.time_raw, time_sec = x.time_sec, payout = x.payout
from records.second_fixes f cross join lateral jsonb_populate_record(null::barrel_db.results, f.new) x where f.source = 'wrong_columns' and f.run_uuid = r.row_uuid;

create temp table touched on commit drop as select distinct k.kind, k.k from records.second_fixes f
  cross join lateral (values ('rider', f.old ->> 'rider_key'), ('rider', f.new ->> 'rider_key'), ('horse', f.old ->> 'horse_key'), ('horse', f.new ->> 'horse_key')) k(kind, k) where f.source = 'wrong_columns' and k.k <> '';

-- names no line carries any more leave the name lists
create temp table gone on commit drop as select t.kind, t.k from pg_temp.touched t
  where not exists (select 1 from barrel_db.results r where t.kind = 'rider' and r.rider_key = t.k) and not exists (select 1 from barrel_db.results r where t.kind = 'horse' and r.horse_key = t.k);
insert into records.columns_kept select 'riders', to_jsonb(p) from barrel_db.riders p join pg_temp.gone g on g.kind = 'rider' and g.k = p.rider_key
  union all select 'horses', to_jsonb(h) from barrel_db.horses h join pg_temp.gone g on g.kind = 'horse' and g.k = h.horse_key;
delete from barrel_db.riders p using pg_temp.gone g where g.kind = 'rider' and p.rider_key = g.k;
delete from barrel_db.horses h using pg_temp.gone g where g.kind = 'horse' and h.horse_key = g.k;

-- the pages of the touched names, with what the barrel lines gave them until now. A shared barn name's page keeps its own copy of the page it was ("before")
create temp table on_a_page on commit drop as select * from records.on_page() union select 'before', s.hub_slug, k.v from horsegpt_read.ent_horse_shared s
  cross join lateral jsonb_array_elements_text(case when jsonb_typeof(s.before -> 'sources' -> 'barrel') = 'array' then s.before -> 'sources' -> 'barrel' else '[]' end) k(v);
create index on pg_temp.on_a_page (slug, kind);
analyze pg_temp.on_a_page;
create temp table hit on commit drop as
select o.kind, o.slug, coalesce(p.sources, h.sources) - 'barrel' = '{}' and bool_and(g.k is not null) and o.kind <> 'before' goes, max(c.class_results) was_n, max(c.money) was_m
from pg_temp.on_a_page o cross join lateral (select case o.kind when 'rider' then 'rider' else 'horse' end list) x
  left join pg_temp.gone g on (g.kind, g.k) = (x.list, o.name_key) left join records.name_runs c on (c.kind, c.name_key) = (x.list, o.name_key)
  left join horsegpt_read.ent_person p on o.kind = 'rider' and p.slug = o.slug left join horsegpt_read.ent_horse h on o.kind <> 'rider' and h.slug = o.slug
where exists (select 1 from pg_temp.on_a_page y join pg_temp.touched t on t.k = y.name_key and t.kind = case y.kind when 'rider' then 'rider' else 'horse' end where (y.kind, y.slug) = (o.kind, o.slug))
group by o.kind, o.slug, p.sources, h.sources;
create temp table goes on commit drop as select kind, slug from pg_temp.hit where goes;

insert into records.columns_kept
  select 'ent_person', to_jsonb(p) from horsegpt_read.ent_person p join pg_temp.hit x on x.kind = 'rider' and x.slug = p.slug
  union all select 'ent_horse', to_jsonb(h) from horsegpt_read.ent_horse h join pg_temp.hit x on x.kind = 'horse' and x.slug = h.slug
  union all select 'ent_horse_shared', to_jsonb(s) from horsegpt_read.ent_horse_shared s join pg_temp.hit x on x.kind = 'before' and x.slug = s.hub_slug
  union all select 'ent_horse_person', to_jsonb(l) from horsegpt_read.ent_horse_person l where l.person_slug in (select slug from pg_temp.goes where kind = 'rider') or l.horse_slug in (select slug from pg_temp.goes where kind = 'horse')
  union all select 'ent_maybe_same', to_jsonb(m) from horsegpt_read.ent_maybe_same m where m.kind = 'person' and (m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')) or m.kind = 'horse' and (m.slug_a in (select slug from pg_temp.goes where kind = 'horse') or m.slug_b in (select slug from pg_temp.goes where kind = 'horse'))
  union all select 'ent_pair_proof', to_jsonb(m) from horsegpt_read.ent_pair_proof m where m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')
  union all select 'ent_join', to_jsonb(j) from horsegpt_read.ent_join j where j.slug in (select slug from pg_temp.goes where kind = 'rider') or j.main_slug in (select slug from pg_temp.goes where kind = 'rider') or j.hub_slug in (select slug from pg_temp.goes where kind = 'rider') or j.own_main in (select slug from pg_temp.goes where kind = 'rider')
  union all select 'ent_part', to_jsonb(q) from horsegpt_read.ent_part q where q.joint_slug in (select slug from pg_temp.goes where kind = 'rider') or q.part_slug in (select slug from pg_temp.goes where kind = 'rider');
delete from horsegpt_read.ent_horse_person l where l.person_slug in (select slug from pg_temp.goes where kind = 'rider') or l.horse_slug in (select slug from pg_temp.goes where kind = 'horse');
delete from horsegpt_read.ent_maybe_same m where m.kind = 'person' and (m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider')) or m.kind = 'horse' and (m.slug_a in (select slug from pg_temp.goes where kind = 'horse') or m.slug_b in (select slug from pg_temp.goes where kind = 'horse'));
delete from horsegpt_read.ent_pair_proof m where m.slug_a in (select slug from pg_temp.goes where kind = 'rider') or m.slug_b in (select slug from pg_temp.goes where kind = 'rider');
delete from horsegpt_read.ent_part q where q.joint_slug in (select slug from pg_temp.goes where kind = 'rider') or q.part_slug in (select slug from pg_temp.goes where kind = 'rider');
delete from horsegpt_read.ent_join j using records.columns_kept c where c.tbl = 'ent_join' and j.slug = c.line ->> 'slug';
insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, before, note) select 'dropped', c.line ->> 'slug', c.line ->> 'main_slug', 'records_36', c.line, 'a page of a name no result carries any more'
  from records.columns_kept c where c.tbl = 'ent_join';
delete from horsegpt_read.ent_person p using pg_temp.goes g where g.kind = 'rider' and p.slug = g.slug;
delete from horsegpt_read.ent_horse h using pg_temp.goes g where g.kind = 'horse' and h.slug = g.slug;

-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.read_class_names();
select records.recount_touched();
select horsegpt_read.count_events(array(select distinct source_event_id from pg_temp.plan));
-- the night's own job gives the mended names their pages. What it adds to a page or a link that was there is kept for the undo
create temp table person_was on commit drop as select slug, results, money, sources from horsegpt_read.ent_person;
create temp table horse_was on commit drop as select slug, results, money, sources, first_year, last_year from horsegpt_read.ent_horse;
select records.read_classes();
insert into records.columns_kept
  select 'ent_person', to_jsonb(p) || to_jsonb(w) from horsegpt_read.ent_person p join pg_temp.person_was w using (slug)
    where p.slug in (select n.slug from records.page_names n where n.kind = 'rider' and n.at = now()) and not exists (select 1 from pg_temp.hit x where x.kind = 'rider' and x.slug = p.slug)
  union all select 'ent_horse', to_jsonb(h) || to_jsonb(w) from horsegpt_read.ent_horse h join pg_temp.horse_was w using (slug)
    where h.slug in (select n.slug from records.page_names n where n.kind = 'horse' and n.at = now()) and not exists (select 1 from pg_temp.hit x where x.kind = 'horse' and x.slug = h.slug)
  union all select 'made_link', to_jsonb(l) from records.page_links l where l.at = now()
  union all select 'made_name', to_jsonb(n) from records.page_names n where n.at = now()
  union all select 'made_change', to_jsonb(c) from records.page_changes c where c.at = now() and not c.made;

-- a page with other lists too keeps the larger number each night, so what only the clocks and the moved lines gave it comes off here.
-- A shared name's copy of its old page is no nightly count, so the lines that left the name are taken off it one by one
create temp table moved on commit drop as select x.k, sum(x.n)::int n, sum(x.m) m from records.second_fixes f cross join lateral (values (f.old ->> 'horse_key', -1, -coalesce((f.old ->> 'payout')::numeric, 0)),
  (f.new ->> 'horse_key', 1, coalesce((f.new ->> 'payout')::numeric, 0))) x(k, n, m) where f.source = 'wrong_columns' and x.k <> '' group by 1;
create temp table now on commit drop as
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
select horsegpt_read.names_events();

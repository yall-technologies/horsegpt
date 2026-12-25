-- Lines whose words stand in the wrong column, as the office printed them. Each group was found by looking the names up: a "rider" we know only as a horse
-- beside a "horse" we know as a rider, or a name where a time should be.
--   1. Horse and rider the wrong way round: 153 lines at ebr-13294, ebr-1498 and SaddleBook's 2028 (Stallion Owners Payout, Maturity).
--   2. ebr-10669, AVERAGE: first and last name in two columns, so the horse stood under time and the time under pay: 104 lines, $2,343.77 nobody won.
--   3. The place typed before the name ("1. Rider Name"): 294 lines at five shows. The number becomes the place where none is given.
--   4. The class printed under the division ("Fut. Trials 1D"), eBarrelRacing pages with no class column: about 900 lines at seven shows.
-- The pages of names that no line carries any more ("1. Rider Name", a horse listed as a person) go; records.gone_pages and gone_names keep them for the undo.
-- Runs after 20261225_records_35_time_words.sql, inside one transaction. Undo: UNDO_20261225_records_36_wrong_columns.sql.
set local statement_timeout = 0;

create table records.gone_pages (kind text not null, slug text not null, page jsonb not null, links jsonb not null, primary key (kind, slug));
comment on table records.gone_pages is 'Pages of names no result carries any more, as they were. deleted, or left with nothing on them when another page leans on them.';
create table records.gone_names (kind text not null, name_key text not null, line jsonb not null, primary key (kind, name_key));
comment on table records.gone_names is 'The same names as the rider and horse lists had them.';
alter table records.gone_pages enable row level security;
alter table records.gone_names enable row level security;
revoke all on records.gone_pages, records.gone_names from public, anon, authenticated;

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

-- names no line carries any more
insert into records.gone_names select 'rider', p.rider_key, to_jsonb(p) from pg_temp.touched t join barrel_db.riders p on t.kind = 'rider' and p.rider_key = t.k where not exists (select 1 from barrel_db.results r where r.rider_key = t.k)
  union all select 'horse', h.horse_key, to_jsonb(h) from pg_temp.touched t join barrel_db.horses h on t.kind = 'horse' and h.horse_key = t.k where not exists (select 1 from barrel_db.results r where r.horse_key = t.k);
delete from pg_temp.touched t using records.gone_names g where (g.kind, g.name_key) = (t.kind, t.k);
delete from barrel_db.riders p using records.gone_names g where g.kind = 'rider' and p.rider_key = g.name_key;
delete from barrel_db.horses h using records.gone_names g where g.kind = 'horse' and h.horse_key = g.name_key;
insert into records.gone_pages select o.kind, o.slug, coalesce(to_jsonb(p), to_jsonb(h)),
    coalesce((select jsonb_agg(to_jsonb(l)) from horsegpt_read.ent_horse_person l where o.slug = case o.kind when 'rider' then l.person_slug else l.horse_slug end), '[]')
  from (select o.kind, o.slug from records.on_page() o left join records.gone_names g on (g.kind, g.name_key) = (o.kind, o.name_key)
    group by 1, 2 having bool_and(g.name_key is not null)) o
  left join horsegpt_read.ent_person p on o.kind = 'rider' and p.slug = o.slug left join horsegpt_read.ent_horse h on o.kind = 'horse' and h.slug = o.slug
  where coalesce(p.sources, h.sources) - 'barrel' = '{}';
create temp table leaned_on on commit drop as select g.kind, g.slug from records.gone_pages g where exists (select 1 from horsegpt_read.ent_join j where g.kind = 'rider' and g.slug in (j.slug, j.main_slug, j.hub_slug, j.own_main))
  or exists (select 1 from horsegpt_read.ent_part x where g.kind = 'rider' and g.slug in (x.joint_slug, x.part_slug)) or exists (select 1 from horsegpt_read.ent_maybe_same m where g.slug in (m.slug_a, m.slug_b))
  or exists (select 1 from horsegpt_read.ent_horse_part x where g.slug in (x.slug, x.main_slug, x.person_slug)) or exists (select 1 from horsegpt_read.ent_horse_shared x where g.slug = x.hub_slug);
delete from horsegpt_read.ent_horse_person l using records.gone_pages g where g.slug = case g.kind when 'rider' then l.person_slug else l.horse_slug end;
delete from horsegpt_read.ent_person p using records.gone_pages g where g.kind = 'rider' and p.slug = g.slug and not exists (select 1 from pg_temp.leaned_on x where (x.kind, x.slug) = (g.kind, g.slug));
delete from horsegpt_read.ent_horse h using records.gone_pages g where g.kind = 'horse' and h.slug = g.slug and not exists (select 1 from pg_temp.leaned_on x where (x.kind, x.slug) = (g.kind, g.slug));
update horsegpt_read.ent_person p set results = 0, money = 0 from pg_temp.leaned_on x where x.kind = 'rider' and p.slug = x.slug;
update horsegpt_read.ent_horse h set results = 0, money = 0 from pg_temp.leaned_on x where x.kind = 'horse' and h.slug = x.slug;

-- the undo of records_28 takes these old numbers back with its own
insert into records.show_sport_names select t.kind, t.k from pg_temp.touched t where not exists (select 1 from records.name_counts c where (c.kind, c.name_key) = (t.kind, t.k)) on conflict do nothing;
select records.read_class_names();
select records.recount_touched();
select horsegpt_read.count_events(array(select distinct source_event_id from pg_temp.plan));
select records.read_classes();
select horsegpt_read.names_events();

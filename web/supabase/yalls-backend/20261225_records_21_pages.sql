-- The list of horse and person pages was made once, on Dec 16. Barrel riders and horses whose first run arrived later had results but no page, and the
-- totals on older pages stood still. Every night, before the names are compared, each barrel name with a run gets a page, each page's barrel total is
-- brought up to date, and each rider is linked to the horses they rode. A new page is its own page: whether two are one person or horse is for the
-- nightly name check to prove, never for this file. Shared barn names and stand-ins such as "Horse 1" are left to the files that look after them.
-- About 1,800 "names" are a whole printed line read as one ("... Open 4D Barrels"); they get no page until the line is read right. The words that give
-- such a line away are in records.no_page; is_on = false lets a word through.
-- Runs after 20261225_records_20_runs.sql, inside one transaction. Undo: UNDO_20261225_records_21_pages.sql.
set local statement_timeout = 0;

create table records.page_changes (
  kind text not null check (kind in ('rider', 'horse')), slug text not null, results integer, money numeric, first_year integer, last_year integer,
  made boolean not null, at timestamptz not null default now(), primary key (kind, slug));
comment on table records.page_changes is 'Pages this job made, and what the totals of the pages it changed said before the first change.';
create table records.page_links (horse_slug text not null, person_slug text not null, at timestamptz not null default now(), primary key (horse_slug, person_slug));
comment on table records.page_links is 'Rider and horse links this job made.';
create table records.no_page (kind text not null check (kind in ('any', 'rider')), pattern text primary key, note text not null, is_on boolean not null default true);
comment on table records.no_page is 'What gives away that a rider or horse name is a printed line, not a name: matched against the name in small letters.';
insert into records.no_page (kind, pattern, note) values
  ('any', '\m[1-6] ?d\M', 'a division: Open 4D Barrels'), ('any', '\$ ?[0-9]', 'an amount'), ('any', '\m[0-9]{1,2}\.[0-9]{3}\M', 'a time'),
  ('any', '\m(open|adult|youth|senior)\M.*\m(jack|jackpot|incentive|payout|results|short go|ibra|nbha)\M', 'a class name'),
  ('any', '^([0-9]+|t|series -) (open|adult|youth)\M', 'a line number and a class'), ('any', '[0-9][a-z]? ?- ?[0-9]+(st|nd|rd|th)\M', 'a division and a place'),
  ('rider', '\mscratch|\mdraw ?#', 'a scratched run or a saved draw'), ('rider', ' on ', 'the rider and the horse in one name');
alter table records.no_page enable row level security;
alter table records.page_changes enable row level security;
alter table records.page_links enable row level security;
revoke all on records.no_page, records.page_changes, records.page_links from public, anon, authenticated;

insert into horsegpt_read.ent_word (list, word, note) values ('not_a_person', 'non member|scratch(ed)?( scratch| rider)?', 'the office wrote why there is no rider');
insert into horsegpt_read.ent_no_person (name_norm, note) select distinct horsegpt_read.ent_norm(r.rider_name), 'records_21' from barrel_db.riders r
  where horsegpt_read.ent_norm(r.rider_name) ~ '^(non member|scratch(ed)?( scratch| rider)?)$' on conflict do nothing;

create function records.is_line(p_kind text, p_name text) returns boolean language sql stable set search_path to '' as $f$
  select exists (select 1 from records.no_page n where n.is_on and n.kind in ('any', p_kind) and lower(p_name) ~ n.pattern) $f$;
revoke all on function records.is_line(text, text) from public, anon, authenticated;

create function records.read_pages() returns jsonb language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare people integer; horses integer; totals integer := 0; links integer; n integer;
begin
  drop table if exists pg_temp.on_page, pg_temp.fresh;
  create temp table on_page on commit drop as
    select 'rider' kind, e.slug, k.v name_key from horsegpt_read.ent_person e, jsonb_array_elements_text(case when jsonb_typeof(e.sources -> 'barrel') = 'array' then e.sources -> 'barrel' else '[]' end) k(v)
    union all select 'horse', h.slug, k.v from horsegpt_read.ent_horse h, jsonb_array_elements_text(case when jsonb_typeof(h.sources -> 'barrel') = 'array' then h.sources -> 'barrel' else '[]' end) k(v);
  create index on pg_temp.on_page (kind, name_key);
  analyze pg_temp.on_page;

  with made as (
    insert into horsegpt_read.ent_person (slug, name, name_norm, roles, city, state, results, money, horses, sources)
    select left(md5('barrel:' || r.rider_key), 12), horsegpt_read.ent_disp(r.rider_name), horsegpt_read.ent_norm(r.rider_name), '{rider}', horsegpt_read.ent_city(r.hometown),
      horsegpt_read.ent_state(r.hometown), c.class_results, c.money, coalesce(r.horses, 0)::int, jsonb_build_object('barrel', jsonb_build_array(r.rider_key))
    from records.name_runs c join barrel_db.riders r on c.kind = 'rider' and r.rider_key = c.name_key
    where horsegpt_read.ent_okname(r.rider_name) and horsegpt_read.ent_norm(r.rider_name) ~ '[a-z]' and not horsegpt_read.names_no_person(r.rider_name)
      and not records.is_line('rider', r.rider_name)
      and not exists (select 1 from pg_temp.on_page o where o.kind = 'rider' and o.name_key = r.rider_key)
    on conflict (slug) do nothing returning slug)
  insert into records.page_changes (kind, slug, made) select 'rider', slug, true from made on conflict do nothing;
  get diagnostics people = row_count;

  with made as (
    insert into horsegpt_read.ent_horse (slug, name, name_norm, breed, foal_year, sire_name, dam_name, results, money, sales, offspring, is_sire, is_dam, sources, first_year, last_year)
    select left(md5('barrel:' || h.horse_key), 12), horsegpt_read.ent_disp(h.horse_name), horsegpt_read.ent_norm(h.horse_name), h.breed, horsegpt_read.ent_year(h.dob),
      horsegpt_read.ent_pname(h.sire), horsegpt_read.ent_pname(h.dam), c.class_results, c.money, 0, 0, false, false, jsonb_build_object('barrel', jsonb_build_array(h.horse_key)),
      extract(year from c.first_date)::int, extract(year from c.last_date)::int
    from records.name_runs c join barrel_db.horses h on c.kind = 'horse' and h.horse_key = c.name_key
    where horsegpt_read.ent_okname(h.horse_name) and horsegpt_read.ent_norm(h.horse_name) ~ '[a-z]' and not horsegpt_read.names_no_horse(h.horse_key) and not horsegpt_read.names_shared(h.horse_key)
      and not records.is_line('horse', h.horse_name)
      and not exists (select 1 from pg_temp.on_page o where o.kind = 'horse' and o.name_key = h.horse_key)
    on conflict (slug) do nothing returning slug)
  insert into records.page_changes (kind, slug, made) select 'horse', slug, true from made on conflict do nothing;
  get diagnostics horses = row_count;

  -- a page with only barrel names says its longest list; one with other lists too keeps the longer of the two
  create temp table fresh on commit drop as
    select o.kind, o.slug, max(c.class_results) results, max(c.money) money, extract(year from min(c.first_date))::int y1, extract(year from max(c.last_date))::int y2
    from pg_temp.on_page o join records.name_runs c on c.kind = o.kind and c.name_key = o.name_key
    where not exists (select 1 from horsegpt_read.ent_horse_part p where o.kind = 'horse' and p.slug = o.slug)
      and not exists (select 1 from horsegpt_read.ent_horse_shared s where o.kind = 'horse' and s.hub_slug = o.slug and s.is_on) group by 1, 2;
  analyze pg_temp.fresh;
  create temp table changed on commit drop as
    select f.kind, f.slug, e.results was, e.money was_money, null::int was_y1, null::int was_y2,
      case when e.sources - 'barrel' = '{}' then f.results else greatest(f.results, e.results) end results, case when e.sources - 'barrel' = '{}' then f.money else greatest(f.money, e.money) end money, f.y1, f.y2
    from pg_temp.fresh f join horsegpt_read.ent_person e on f.kind = 'rider' and e.slug = f.slug
    union all select f.kind, f.slug, h.results, h.money, h.first_year, h.last_year, case when h.sources - 'barrel' = '{}' then f.results else greatest(f.results, h.results) end,
      case when h.sources - 'barrel' = '{}' then f.money else greatest(f.money, h.money) end, least(f.y1, h.first_year), greatest(f.y2, h.last_year)
    from pg_temp.fresh f join horsegpt_read.ent_horse h on f.kind = 'horse' and h.slug = f.slug;
  delete from pg_temp.changed c where (c.was, c.was_money) is not distinct from (c.results, c.money) and (c.kind = 'rider' or (c.was_y1, c.was_y2) is not distinct from (c.y1, c.y2));
  insert into records.page_changes (kind, slug, results, money, first_year, last_year, made) select kind, slug, was, was_money, was_y1, was_y2, false from pg_temp.changed on conflict do nothing;
  update horsegpt_read.ent_person e set results = c.results, money = c.money from pg_temp.changed c where c.kind = 'rider' and e.slug = c.slug;
  get diagnostics n = row_count; totals := n;
  update horsegpt_read.ent_horse h set results = c.results, money = c.money, first_year = c.y1, last_year = c.y2 from pg_temp.changed c where c.kind = 'horse' and h.slug = c.slug;
  get diagnostics n = row_count; totals := totals + n;
  drop table pg_temp.changed;

  -- who rode what: a page made just now is found by its name, like the older ones
  insert into pg_temp.on_page select c.kind, c.slug, k.v from records.page_changes c left join horsegpt_read.ent_person e on c.kind = 'rider' and e.slug = c.slug
    left join horsegpt_read.ent_horse h on c.kind = 'horse' and h.slug = c.slug cross join lateral jsonb_array_elements_text(coalesce(e.sources, h.sources) -> 'barrel') k(v)
    where c.made and not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.slug = c.slug);
  analyze pg_temp.on_page;
  with rode as materialized (
    select r.rider_key, r.horse_key, count(*)::int runs, min(horsegpt_read.d(r.event_date)) d1, max(horsegpt_read.d(r.event_date)) d2 from barrel_db.results_money r
    where r.sport is null and r.counts_as is null and r.rider_key <> '' and r.horse_key <> '' group by 1, 2),
  pairs as (
    select h.slug hs, p.slug ps, sum(r.runs)::int runs, min(r.d1) d1, max(r.d2) d2 from rode r join pg_temp.on_page h on h.kind = 'horse' and h.name_key = r.horse_key
    join pg_temp.on_page p on p.kind = 'rider' and p.name_key = r.rider_key group by 1, 2),
  made as (
    insert into horsegpt_read.ent_horse_person (horse_slug, person_slug, role, n, first_date, last_date) select x.hs, x.ps, 'rider', x.runs, x.d1, x.d2 from pairs x
    where not exists (select 1 from horsegpt_read.ent_horse_person l where l.horse_slug = x.hs and l.person_slug = x.ps and l.role = 'rider') returning horse_slug, person_slug)
  insert into records.page_links (horse_slug, person_slug) select * from made on conflict do nothing;
  get diagnostics links = row_count;
  return jsonb_build_object('people', people, 'horses', horses, 'totals', totals, 'links', links);
end $f$;
revoke all on function records.read_pages() from public, anon, authenticated;

create function records.undo_pages() returns void language sql security definer set search_path to '' as $f$
  delete from horsegpt_read.ent_horse_person l using records.page_links m where l.role = 'rider' and l.horse_slug = m.horse_slug and l.person_slug = m.person_slug;
  delete from horsegpt_read.ent_person e using records.page_changes c where c.kind = 'rider' and c.made and e.slug = c.slug;
  delete from horsegpt_read.ent_horse h using records.page_changes c where c.kind = 'horse' and c.made and h.slug = c.slug;
  update horsegpt_read.ent_person e set results = c.results, money = c.money from records.page_changes c where c.kind = 'rider' and not c.made and e.slug = c.slug;
  update horsegpt_read.ent_horse h set results = c.results, money = c.money, first_year = c.first_year, last_year = c.last_year from records.page_changes c
    where c.kind = 'horse' and not c.made and h.slug = c.slug;
  delete from records.page_links;
  delete from records.page_changes;
$f$;
revoke all on function records.undo_pages() from public, anon, authenticated;

select records.edit_fn('records.read_classes()', array[
  ['runs integer := records.read_name_runs();', 'runs integer := records.read_name_runs(); pages jsonb := records.read_pages();'],
  ['''name_runs'', runs)', '''name_runs'', runs, ''pages'', pages)']], '21');
select records.read_pages();

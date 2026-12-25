-- The list of horse and person pages was made once, on Dec 16. Barrel riders and horses whose first run arrived later had results but no page, and the
-- totals on older pages stood still. Every night, before the names are compared, each barrel name with a run finds its page:
--   1. a page of the same name that shares a horse (for a rider) or a rider (for a horse) with it. "Leo-2" is Leo entered a second time by the same rider;
--   2. the only page of that name (or the only one of several that has results), when that page is a barrel page. A page made from PRCA, roping or
--      registry records may be another person, or another horse of a short barn name: a name alone proves nothing there, so it waits;
--   3. a new page, when no page has that name.
-- What fits none of these gets no page and waits in records.page_waiting with the reason; its results still open from the results pages. So does a "name"
-- that is a whole printed line, an office note or half a name: the words that give those away are in records.no_page, is_on = false lets a word through.
-- Shared barn names and stand-ins such as "Horse 1" are left to the files that look after them. Changes no result row.
-- Runs after 20261225_records_20_runs.sql, inside one transaction. Undo: UNDO_20261225_records_21_pages.sql.
set local statement_timeout = 0;

create table records.page_changes (
  kind text not null check (kind in ('rider', 'horse')), slug text not null, results integer, money numeric, first_year integer, last_year integer,
  made boolean not null, at timestamptz not null default now(), primary key (kind, slug));
comment on table records.page_changes is 'Pages this job made, and what the totals of the pages it changed said before the first change.';
create table records.page_links (horse_slug text not null, person_slug text not null, at timestamptz not null default now(), primary key (horse_slug, person_slug));
comment on table records.page_links is 'Rider and horse links this job made.';
create table records.page_names (kind text not null check (kind in ('rider', 'horse')), name_key text not null, slug text not null, why text not null, at timestamptz not null default now(), primary key (kind, name_key));
comment on table records.page_names is 'Barrel names this job added to a page that was already there, and why that page.';
create table records.page_waiting (kind text not null, name_key text not null, name text, runs integer not null, why text not null, primary key (kind, name_key));
comment on table records.page_waiting is 'Barrel names with runs and no page, and why. Written again every night.';
create table records.list_adds (kind text not null check (kind in ('rider', 'horse')), name_key text not null, at timestamptz not null default now(), primary key (kind, name_key));
comment on table records.list_adds is 'Names this job added to the rider and horse lists, because runs carried them and the lists did not.';
create table records.no_page (kind text not null check (kind in ('any', 'rider', 'horse')), pattern text primary key, note text not null, is_on boolean not null default true);
comment on table records.no_page is 'What gives away that a rider or horse name is a printed line, a note or half a name: matched against the name in small letters.';
insert into records.no_page (kind, pattern, note) values
  ('any', '\m[1-6] ?d\M', 'a division: Open 4D Barrels'), ('any', '\$ ?[0-9]', 'an amount'), ('any', '\m[0-9]{1,2}\.[0-9]{3}\M', 'a time'),
  ('any', '\m(open|adult|youth|senior)\M.*\m(jack|jackpot|incentive|payout|results|short go|ibra|nbha)\M', 'a class name'),
  ('any', '^([0-9]+|t|series -) (open|adult|youth)\M', 'a line number and a class'), ('any', '[0-9][a-z]? ?- ?[0-9]+(st|nd|rd|th)\M', 'a division and a place'),
  ('any', '^\W*(n ?/? ?a|tb[adn]|to be (determined|named|announced)|un(named|known|registered)|no ?name|no ?shows?)\W*$', 'nobody typed a name'),
  ('any', '\m(vet|turn|draw)(ed|s|n)? ?outs?\M|\mcarry ?overs?\M|\msee office\M|\mdid not\M', 'an office note'), ('any', 'registered.?name|barn.?name', 'a form label'),
  ('any', '\mj(ane|ohn) doe\M', 'a made-up name'), ('rider', '\mbarrels?$', 'a class name'), ('any', '^[-,/]', 'the end of a name, its start is missing'),
  ('any', ',? (ab|ar|az|bc|fl|ia|il|ks|ky|mb|mn|nc|nd|nj|nm|nv|ny|sc|sd|sk|tn|tx|ut|wi|wv|wy)$', 'a town stuck to the name'),
  ('any', '^[a-z. ]+, ?([a-z]{2}|france|s\. africa) ', 'a town before the name'),
  ('rider', '\mscratch|\mdraw ?#', 'a scratched run or a saved draw'), ('rider', ' on ', 'the rider and the horse in one name'), ('rider', '^\W*[^ ]+\W*$', 'one word is not a full name'),
  ('rider', '\m(sweepstakes?|results?|total|payout|added money)\M', 'a class or a total'), ('rider', '^[0-9]{3,} ', 'a number stuck before the name'),
  ('rider', '\mstakes$', 'a class name');
insert into records.settings (key, value, note) values
  ('page_word_letters', 12, 'a horse name of one word and fewer letters than this is a barn name many horses share'),
  ('page_foaled_from', 1985, 'a run with no date never goes by name alone to a horse foaled before this year'),
  ('page_age_from', 2, 'a horse younger than this at its first run is another horse'),
  ('page_age_to', 35, 'and so is one older than this') on conflict (key) do nothing;

insert into horsegpt_read.ent_word (list, word, note) values ('not_a_person', 'non member|scratch(ed)?( scratch| rider)?', 'the office wrote why there is no rider');
insert into horsegpt_read.ent_no_person (name_norm, note) select distinct horsegpt_read.ent_norm(r.rider_name), 'records_21' from barrel_db.riders r
  where horsegpt_read.ent_norm(r.rider_name) ~ '^(non member|scratch(ed)?( scratch| rider)?)$' on conflict do nothing;

create function records.is_line(p_kind text, p_name text) returns boolean language sql stable set search_path to '' as $f$
  select exists (select 1 from records.no_page n where n.is_on and n.kind in ('any', p_kind) and lower(p_name) ~ n.pattern) $f$;
-- A name without its entry mark: Leo-2, Percy:1 and Moon (2) are second entries, and "-Sr" or "-Y" after a rider is the class they entered.
-- p_sure: only marks that are never part of a name; Halo2 and Rocket 2 can be names of their own.
create function records.no_mark(p_kind text, p_name text, p_sure boolean) returns text language sql immutable set search_path to '' as $f$
  select case when length(regexp_replace(t, '[^A-Za-z]', '', 'g')) >= 3 then t end from (select btrim(case
    when p_kind = 'rider' then regexp_replace(p_name, '\s*-\s*(y|yth|youth|sr|senior|s)\M.*$', '', 'i')
    when p_sure then regexp_replace(p_name, '\s*([-:#]+\s*#?[1-9]|\((#?[1-9]|1st|2nd|3rd|[4-9]th)\))\s*$', '', 'i')
    else regexp_replace(p_name, '([^0-9 ])\s*[1-9]\s*$', '\1') end) t) x where t <> btrim(p_name) $f$;

-- runs can carry a name the lists never got (NBHA), and the results search reads the lists
create function records.add_names() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer; m integer;
begin
  with made as (insert into barrel_db.riders (rider_key, rider_name, hometown, results, horses, sources, usd_won, row_uuid)
    select r.rider_key, min(r.rider_name), min(r.rider_hometown), count(*), count(distinct r.horse_key), count(distinct r.source_platform), sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD'), gen_random_uuid()
    from barrel_db.results r where r.dup_reason is null and r.rider_key <> '' and not exists (select 1 from barrel_db.riders p where p.rider_key = r.rider_key) group by 1 returning rider_key)
  insert into records.list_adds (kind, name_key) select 'rider', rider_key from made on conflict do nothing;
  get diagnostics n = row_count;
  with made as (insert into barrel_db.horses (horse_key, horse_name, results, riders, sources, usd_won, first_date, last_date, row_uuid)
    select r.horse_key, min(r.horse_name), count(*), count(distinct r.rider_key), count(distinct r.source_platform), sum(r.payout) filter (where coalesce(r.payout_currency, 'USD') = 'USD'), min(r.event_date), max(r.event_date), gen_random_uuid()
    from barrel_db.results r where r.dup_reason is null and r.horse_key <> '' and not exists (select 1 from barrel_db.horses h where h.horse_key = r.horse_key) group by 1 returning horse_key)
  insert into records.list_adds (kind, name_key) select 'horse', horse_key from made on conflict do nothing;
  get diagnostics m = row_count;
  return n + m;
end $f$;

-- the barrel names each page lists
create function records.on_page() returns table (kind text, slug text, name_key text) language sql stable set search_path to '' as $f$
  select 'rider', e.slug, k.v from horsegpt_read.ent_person e, jsonb_array_elements_text(case when jsonb_typeof(e.sources -> 'barrel') = 'array' then e.sources -> 'barrel' else '[]' end) k(v)
  union all select 'horse', h.slug, k.v from horsegpt_read.ent_horse h, jsonb_array_elements_text(case when jsonb_typeof(h.sources -> 'barrel') = 'array' then h.sources -> 'barrel' else '[]' end) k(v) $f$;

-- where each name without a page belongs
create function records.place_names() returns void language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare pass text; s jsonb := (select jsonb_object_agg(key, value) from records.settings where key like 'page_%');
  letters integer := (s->>'page_word_letters')::int; foaled_from integer := (s->>'page_foaled_from')::int; age_from integer := (s->>'page_age_from')::int; age_to integer := (s->>'page_age_to')::int;
begin
  drop table if exists pg_temp.cand, pg_temp.rode, pg_temp.near, pg_temp.named;
  create temp table rode on commit drop as
    select r.rider_key, r.horse_key, count(*)::int n, min(horsegpt_read.d(r.event_date)) d1, max(horsegpt_read.d(r.event_date)) d2 from barrel_db.results_money r
    where r.sport is null and r.counts_as is null and r.rider_key <> '' and r.horse_key <> '' group by 1, 2;
  create index on pg_temp.rode (horse_key);
  create index on pg_temp.rode (rider_key);
  analyze pg_temp.rode;
  create temp table cand on commit drop as
    select c.kind, c.name_key, l.nm, horsegpt_read.ent_norm(l.nm) nn, horsegpt_read.ent_norm(coalesce(records.no_mark(c.kind, l.nm, true), records.no_mark(c.kind, l.nm, false))) base,
      records.no_mark(c.kind, l.nm, true) is not null marked, c.class_results runs, extract(year from c.first_date)::int y1, null::text slug, null::text why
    from records.name_runs c join (select 'rider' kind, r.rider_key k, r.rider_name nm from barrel_db.riders r union all select 'horse', h.horse_key, h.horse_name from barrel_db.horses h) l on l.kind = c.kind and l.k = c.name_key
    where not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.name_key = c.name_key)
      and case c.kind when 'rider' then not horsegpt_read.names_no_person(l.nm) else not horsegpt_read.names_no_horse(l.k) and not horsegpt_read.names_shared(l.k) end;
  update pg_temp.cand c set why = 'a printed line, a note or half a name' where not horsegpt_read.ent_okname(c.nm) or c.nn is null or c.nn !~ '[a-z]' or records.is_line(c.kind, c.nm);
  -- who a name was seen with: horses for a rider, riders for a horse. Barn names many share, and stand-ins, prove nothing
  create temp table near on commit drop as
    select c.kind, c.name_key, r.horse_key other from pg_temp.cand c join pg_temp.rode r on r.rider_key = c.name_key
      where c.kind = 'rider' and c.why is null and not horsegpt_read.names_shared(r.horse_key) and not horsegpt_read.names_no_horse(r.horse_key)
    union all select c.kind, c.name_key, r.rider_key from pg_temp.cand c join pg_temp.rode r on r.horse_key = c.name_key where c.kind = 'horse' and c.why is null and not horsegpt_read.names_no_person(r.rider_key);
  create index on pg_temp.near (kind, name_key);
  analyze pg_temp.near;
  -- Halo2 is a second entry when a rider of Halo rode it; with nothing to say so it is a name of its own
  update pg_temp.cand c set marked = true where not c.marked and c.base is not null and exists (select 1 from pg_temp.cand d join pg_temp.near a on a.kind = d.kind and a.name_key = d.name_key
    join pg_temp.near b on b.kind = c.kind and b.name_key = c.name_key and b.other = a.other where d.kind = c.kind and d.nn = c.base);
  -- a number stuck to the last word (Halo2) while Halo is a name we have: too likely a second entry to start a page of its own
  update pg_temp.cand c set marked = true where not c.marked and c.kind = 'horse' and c.nm ~ '[A-Za-z][1-9]\s*$'
    and (exists (select 1 from horsegpt_read.ent_horse h where h.name_norm = c.base) or exists (select 1 from pg_temp.cand d where d.kind = 'horse' and d.nn = c.base and d.why is null));

  foreach pass in array array['plain', 'marked'] loop
    drop table if exists pg_temp.named;
    create temp table named on commit drop as
      select 'rider' kind, e.slug, horsegpt_read.names_main(e.slug) main, e.name_norm nn, e.results, null::int foaled, e.sources ?| array['prca', 'equine', 'roping'] elsewhere
        from horsegpt_read.ent_person e where e.name_norm in (select unnest(array[c.nn, c.base]) from pg_temp.cand c where c.kind = 'rider' and c.why is null)
      union all select 'horse', h.slug, h.slug, h.name_norm, h.results, h.foal_year, h.sources ?| array['equine', 'roping', 'allbreed'] and h.name_norm !~ ' ' and length(h.name_norm) < letters
        from horsegpt_read.ent_horse h where h.name_norm in (select unnest(array[c.nn, c.base]) from pg_temp.cand c where c.kind = 'horse' and c.why is null);
    create index on pg_temp.named (kind, nn);
    analyze pg_temp.named;
    -- 1. the same name, seen with the same horse or rider
    update pg_temp.cand c set slug = q.slug, why = case c.kind when 'rider' then 'same name, same horse' else 'same name, same rider' end from (
      select distinct on (x.kind, x.name_key) x.kind, x.name_key, x.slug from (
        select c.kind, c.name_key, p.slug, count(*) both_seen, max(p.results) results from pg_temp.cand c join pg_temp.named p on p.kind = c.kind and p.nn in (c.nn, c.base)
        join lateral (select r.horse_key other from pg_temp.on_page o join pg_temp.rode r on r.rider_key = o.name_key where c.kind = 'rider' and o.kind = 'rider' and o.slug = p.slug
          union select r.rider_key from pg_temp.on_page o join pg_temp.rode r on r.horse_key = o.name_key where c.kind = 'horse' and o.kind = 'horse' and o.slug = p.slug
          union select t.rider_key from horsegpt_read.ent_horse_part t where c.kind = 'horse' and t.main_slug = p.slug) s on true
        join pg_temp.near a on a.kind = c.kind and a.name_key = c.name_key and a.other = s.other
        where c.slug is null and c.why is null group by 1, 2, 3) x order by x.kind, x.name_key, x.both_seen desc, x.results desc nulls last, x.slug) q
    where c.kind = q.kind and c.name_key = q.name_key;
    -- 2. the only page of that name. A horse too young or too old for the run is another horse
    update pg_temp.cand c set slug = q.slug, why = case when q.pages = 1 then 'the only page of this name' else 'the only page of this name with results' end from (
      select c.kind, c.name_key, count(distinct p.main) pages, count(distinct p.main) filter (where p.results > 0) busy,
        coalesce(min(p.main) filter (where p.results > 0), min(p.main)) slug, bool_or(p.elsewhere) elsewhere from pg_temp.cand c join pg_temp.named p on p.kind = c.kind and p.nn = c.nn
      where c.slug is null and c.why is null and not (c.marked and pass = 'plain') and (p.foaled is null or c.y1 between p.foaled + age_from and p.foaled + age_to or (c.y1 is null and p.foaled >= foaled_from)) group by 1, 2) q
    where c.kind = q.kind and c.name_key = q.name_key and (q.pages = 1 or q.busy = 1) and not q.elsewhere;
    -- 3. a new page, one for all the spellings of a name; a second entry only starts one when no page has the name and one rider links all its entries
    insert into pg_temp.new_page (kind, slug, name_key, name, keys)
    select g.kind, left(md5('barrel:' || g.keys[1]), 12), g.keys[1], case when g.marked then coalesce(records.no_mark(g.kind, g.nm, true), records.no_mark(g.kind, g.nm, false)) else g.nm end, g.keys
    from (select c.kind, case when c.marked then c.base else c.nn end n, c.marked, array_agg(c.name_key order by c.runs desc, c.name_key) keys, (array_agg(c.nm order by c.runs desc, c.name_key))[1] nm, min(c.y1) y1
      from pg_temp.cand c where c.slug is null and c.why is null and c.marked = (pass = 'marked') group by 1, 2, 3) g
    where not exists (select 1 from pg_temp.named p where p.kind = g.kind and p.nn = g.n and (g.marked or p.foaled is null or g.y1 is null or g.y1 between p.foaled + age_from and p.foaled + age_to))
      and (not g.marked or cardinality(g.keys) = 1 or exists (select 1 from pg_temp.near a where a.kind = g.kind and a.name_key = any (g.keys) group by a.other having count(distinct a.name_key) = cardinality(g.keys)))
    on conflict do nothing;
    update pg_temp.cand c set slug = p.slug, why = 'new page' from pg_temp.new_page p where p.kind = c.kind and c.name_key = any (p.keys) and c.slug is null;
    perform records.make_pages();
  end loop;

  delete from records.page_waiting;
  insert into records.page_waiting (kind, name_key, name, runs, why)
    select c.kind, c.name_key, c.nm, c.runs, coalesce(c.why, case when c.marked then 'a second entry, and nothing shows whose'
      when (select count(distinct p.main) from pg_temp.named p where p.kind = c.kind and p.nn = c.nn) = 1 then 'one page has this name, and nothing shows it is the same one'
      else 'several pages have this name' end) from pg_temp.cand c where c.slug is null;
end $f$;

create function records.make_pages() returns void language plpgsql security definer set search_path to '' as $f$
begin
  -- names that go to a page that was there already
  with home as (select c.kind, c.slug, c.name_key, c.why from pg_temp.cand c where c.slug is not null and c.why <> 'new page' and not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.name_key = c.name_key))
  insert into records.page_names as x (kind, name_key, slug, why) select h.kind, h.name_key, h.slug, h.why from home h on conflict (kind, name_key) do update set slug = excluded.slug, why = excluded.why, at = now();
  update horsegpt_read.ent_person e set sources = e.sources || jsonb_build_object('barrel', coalesce(e.sources -> 'barrel', '[]') || q.keys) from (
    select c.slug, jsonb_agg(c.name_key order by c.runs desc, c.name_key) keys from pg_temp.cand c where c.kind = 'rider' and c.slug is not null and c.why <> 'new page'
      and not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.name_key = c.name_key) group by 1) q where e.slug = q.slug;
  update horsegpt_read.ent_horse e set sources = e.sources || jsonb_build_object('barrel', coalesce(e.sources -> 'barrel', '[]') || q.keys) from (
    select c.slug, jsonb_agg(c.name_key order by c.runs desc, c.name_key) keys from pg_temp.cand c where c.kind = 'horse' and c.slug is not null and c.why <> 'new page'
      and not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.name_key = c.name_key) group by 1) q where e.slug = q.slug;

  with made as (
    insert into horsegpt_read.ent_person (slug, name, name_norm, roles, city, state, results, money, horses, sources)
    select p.slug, horsegpt_read.ent_disp(p.name), horsegpt_read.ent_norm(p.name), '{rider}', horsegpt_read.ent_city(r.hometown), horsegpt_read.ent_state(r.hometown), 0, 0, coalesce(r.horses, 0)::int, jsonb_build_object('barrel', to_jsonb(p.keys))
    from pg_temp.new_page p join barrel_db.riders r on p.kind = 'rider' and r.rider_key = p.name_key on conflict (slug) do nothing returning slug)
  insert into records.page_changes (kind, slug, made) select 'rider', slug, true from made on conflict (kind, slug) do update set made = true;
  with made as (
    insert into horsegpt_read.ent_horse (slug, name, name_norm, breed, foal_year, sire_name, dam_name, results, money, sales, offspring, is_sire, is_dam, sources)
    select p.slug, horsegpt_read.ent_disp(p.name), horsegpt_read.ent_norm(p.name), h.breed, horsegpt_read.ent_year(h.dob), horsegpt_read.ent_pname(h.sire), horsegpt_read.ent_pname(h.dam), 0, 0, 0, 0, false, false, jsonb_build_object('barrel', to_jsonb(p.keys))
    from pg_temp.new_page p join barrel_db.horses h on p.kind = 'horse' and h.horse_key = p.name_key on conflict (slug) do nothing returning slug)
  insert into records.page_changes (kind, slug, made) select 'horse', slug, true from made on conflict (kind, slug) do update set made = true;
  insert into pg_temp.on_page select c.kind, c.slug, c.name_key from pg_temp.cand c where c.slug is not null and not exists (select 1 from pg_temp.on_page o where o.kind = c.kind and o.name_key = c.name_key);
  analyze pg_temp.on_page;
end $f$;

create function records.read_pages() returns jsonb language plpgsql security definer set search_path to '' set work_mem to '256MB' as $f$
declare names integer := records.add_names(); totals integer := 0; links integer; n integer;
begin
  drop table if exists pg_temp.on_page, pg_temp.fresh, pg_temp.new_page;
  create temp table on_page on commit drop as select * from records.on_page();
  create index on pg_temp.on_page (kind, name_key);
  create index on pg_temp.on_page (kind, slug);
  analyze pg_temp.on_page;
  create temp table new_page (kind text, slug text, name_key text, name text, keys text[], primary key (kind, slug)) on commit drop;
  perform records.place_names();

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

  with pairs as (
    select h.slug hs, p.slug ps, sum(r.n)::int runs, min(r.d1) d1, max(r.d2) d2 from pg_temp.rode r join pg_temp.on_page h on h.kind = 'horse' and h.name_key = r.horse_key
    join pg_temp.on_page p on p.kind = 'rider' and p.name_key = r.rider_key group by 1, 2),
  made as (
    insert into horsegpt_read.ent_horse_person (horse_slug, person_slug, role, n, first_date, last_date) select x.hs, x.ps, 'rider', x.runs, x.d1, x.d2 from pairs x
    where not exists (select 1 from horsegpt_read.ent_horse_person l where l.horse_slug = x.hs and l.person_slug = x.ps and l.role = 'rider') returning horse_slug, person_slug)
  insert into records.page_links (horse_slug, person_slug) select * from made on conflict do nothing;
  get diagnostics links = row_count;
  return (select jsonb_build_object('list_names', names, 'people', count(*) filter (where p.kind = 'rider'), 'horses', count(*) filter (where p.kind = 'horse')) from pg_temp.new_page p)
    || jsonb_build_object('totals', totals, 'links', links, 'waiting', (select count(*) from records.page_waiting),
      'added_to_a_page', (select count(*) from pg_temp.cand c where c.slug is not null and c.why <> 'new page'));
end $f$;
revoke all on function records.is_line(text, text), records.no_mark(text, text, boolean), records.add_names(), records.on_page(), records.place_names(), records.make_pages(), records.read_pages() from public, anon, authenticated;

-- Everything the job did, taken back. A join, suggestion or split that a later night built on one of its pages goes with the page, and is written down.
create function records.undo_pages() returns void language plpgsql security definer set search_path to '' as $f$
declare gone_p text[] := array(select slug from records.page_changes where kind = 'rider' and made); gone_h text[] := array(select slug from records.page_changes where kind = 'horse' and made);
begin
  insert into horsegpt_read.ent_join_log (action, slug, main_slug, actor, before, note) select 'dropped', j.slug, j.main_slug, 'undo of records_21', to_jsonb(j), 'one of the two pages is taken back'
    from horsegpt_read.ent_join j where j.slug = any (gone_p) or j.main_slug = any (gone_p) or j.hub_slug = any (gone_p) or j.own_main = any (gone_p);
  delete from horsegpt_read.ent_join j where j.slug = any (gone_p) or j.main_slug = any (gone_p) or j.hub_slug = any (gone_p) or j.own_main = any (gone_p);
  delete from horsegpt_read.ent_pair_proof x where x.slug_a = any (gone_p) or x.slug_b = any (gone_p);
  delete from horsegpt_read.ent_maybe_same x where x.slug_a = any (case x.kind when 'person' then gone_p else gone_h end) or x.slug_b = any (case x.kind when 'person' then gone_p else gone_h end);
  delete from horsegpt_read.ent_part x where x.joint_slug = any (gone_p) or x.part_slug = any (gone_p);
  update horsegpt_read.ent_no_person x set slugs = array(select u from unnest(x.slugs) u where u <> all (gone_p)) where x.slugs && gone_p;
  update horsegpt_read.ent_placeholder x set slugs = array(select u from unnest(x.slugs) u where u <> all (gone_h)) where x.slugs && gone_h;
  -- a shared barn name keeps its split pages: only the way back to the page that goes is forgotten
  update horsegpt_read.ent_horse_part x set person_slug = null where x.person_slug = any (gone_p);
  update horsegpt_read.ent_horse_shared x set hub_slug = null, before = null, only_name = false where x.hub_slug = any (gone_h);
  delete from horsegpt_read.ent_horse_person l using records.page_links m where l.role = 'rider' and l.horse_slug = m.horse_slug and l.person_slug = m.person_slug;
  delete from horsegpt_read.ent_horse_person l where l.person_slug = any (gone_p) or l.horse_slug = any (gone_h);
  delete from horsegpt_read.ent_person e where e.slug = any (gone_p);
  delete from horsegpt_read.ent_horse h where h.slug = any (gone_h);

  update horsegpt_read.ent_person e set sources = case when q.keep = '[]' then e.sources - 'barrel' else e.sources || jsonb_build_object('barrel', q.keep) end from (
    select p.slug, coalesce((select jsonb_agg(k.v order by k.i) from jsonb_array_elements(p.sources -> 'barrel') with ordinality k(v, i) where not k.v #>> '{}' = any (m.keys)), '[]') keep
    from horsegpt_read.ent_person p join (select slug, array_agg(name_key) keys from records.page_names where kind = 'rider' group by 1) m using (slug)) q where e.slug = q.slug;
  update horsegpt_read.ent_horse e set sources = case when q.keep = '[]' then e.sources - 'barrel' else e.sources || jsonb_build_object('barrel', q.keep) end from (
    select p.slug, coalesce((select jsonb_agg(k.v order by k.i) from jsonb_array_elements(p.sources -> 'barrel') with ordinality k(v, i) where not k.v #>> '{}' = any (m.keys)), '[]') keep
    from horsegpt_read.ent_horse p join (select slug, array_agg(name_key) keys from records.page_names where kind = 'horse' group by 1) m using (slug)) q where e.slug = q.slug;
  update horsegpt_read.ent_person e set results = c.results, money = c.money from records.page_changes c where c.kind = 'rider' and not c.made and e.slug = c.slug;
  update horsegpt_read.ent_horse h set results = c.results, money = c.money, first_year = c.first_year, last_year = c.last_year from records.page_changes c
    where c.kind = 'horse' and not c.made and h.slug = c.slug;
  delete from barrel_db.riders r using records.list_adds a where a.kind = 'rider' and r.rider_key = a.name_key;
  delete from barrel_db.horses h using records.list_adds a where a.kind = 'horse' and h.horse_key = a.name_key;
end $f$;
revoke all on function records.undo_pages() from public, anon, authenticated;

select records.edit_fn('records.read_classes()', array[
  ['runs integer := records.read_name_runs();', 'runs integer := records.read_name_runs(); pages jsonb := records.read_pages();'],
  ['''name_runs'', runs)', '''name_runs'', runs, ''pages'', pages)']], '21');
select records.read_pages();

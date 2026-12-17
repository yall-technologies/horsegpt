-- HorseGPT: add every horse and person named in a results source that had no page yet (yalls-backend, 2026-12-16).
-- Kinnon 08:22Z: "not all the horses and people are showing". The 20261216h build only took people from rider/contestant
-- lists (e.g. prca_db.api_contestants), so names that only appear in result rows (PRCA history, WPRA, Saddlebook, 45col,
-- NBHA, cutting/racing, Brazil, Italy, jackpots...) had no page and no search hit.
-- Run with \i from the folder holding gaps/src.sql (builds temp g_n: src, k p|h, n norm name, nm, rows).
-- Adds rows only (never changes an existing page). Slugs follow the contract: 'prca:'||contestant_id for PRCA people,
-- else left(md5('name:'||name_norm||':'),12). sources = {"prca":[id]} (results lines show) or {"listed_in":[...]}.
-- results = the most rows in any one source (sources overlap, so they are not added up). money is left empty.
-- Then rerun 20261216j_entity_junk_archive.sql (junk rules) and the stats refresh.
-- UNDO: delete from horsegpt_read.ent_person where sources ? 'fill_20261216k';
--       delete from horsegpt_read.ent_horse  where sources ? 'fill_20261216k'; select horsegpt_read.ent_refresh_stats();
set statement_timeout = 0;
begin;
\ir 20261216k_entity_fill_src.sql
-- "Last, First" people -> "First Last" so they meet the page that already exists
update g_n set nm = btrim(split_part(nm, ',', 2)) || ' ' || btrim(split_part(nm, ',', 1))
  where k like 'p%' and nm ~ '^[A-Za-z''. -]+, [A-Za-z''. -]+$';
update g_n set n = horsegpt_read.ent_norm(nm) where k like 'p%';
-- lines that are not names: money, reg numbers, headings, places, placeholders
delete from g_n where nm ~ '[$*:@#]' or nm ~* '^\s*q-?\d' or n ~ '^[0-9 ]+$' or nm ~* 'season|non member|draw.in|scratch|pending|^open |^youth |^novice |division|go round'
  or n in ('horse','rider','roper','n a','na','none','unknown','tbd','no horse','no name','x','header','heeler','owner','trainer','breeder')
  or nm ~ '^[A-Z][a-z]+( [A-Z][a-z]+)?, [A-Z][a-z]{1,4}\.$';
delete from g_n where k like 'p%' and nm ~ '[0-9]';
create index on g_n (k, n);
-- PRCA contestants: keep their id so the person page shows their PRCA results
create temp table f_prca as
select horsegpt_read.ent_norm(contestant_name) n, regexp_replace(min(contestant_id),'\.0$','') id, min(contestant_name) nm,
       min(hometown) hometown, count(*) rows
from prca_db.history_results where contestant_id is not null and contestant_name is not null group by 1;

create temp table f_p as
select g.n, (array_agg(g.nm order by g.rows desc))[1] nm, max(g.rows)::int results,
  array_agg(distinct g.src order by g.src) srcs,
  array_remove(array[
    case when bool_or(g.k = 'p' and g.src in ('roping_db.jackpot_results','roping_db.wpra_breakaway')) then 'roper' end,
    case when bool_or(g.k = 'p' and g.src not in ('roping_db.jackpot_results','roping_db.wpra_breakaway')) then 'rider' end,
    case when bool_or(g.k = 'po') then 'owner' end,
    case when bool_or(g.k = 'pt') then 'trainer' end,
    case when bool_or(g.k = 'pb') then 'breeder' end], null) roles
from g_n g
where g.k like 'p%' and g.n ~ '[a-z]' and length(g.n) >= 3
  and not exists (select 1 from horsegpt_read.ent_person p where p.name_norm = g.n)
  and horsegpt_read.ent_junk_person_rule(g.nm) is null
group by g.n;

insert into horsegpt_read.ent_person (slug, name, name_norm, roles, city, state, results, money, horses, sources)
select left(md5(case when pr.id is not null then 'prca:'||pr.id else 'name:'||f.n||':' end),12),
  horsegpt_read.ent_disp(f.nm), f.n, f.roles,
  horsegpt_read.ent_city(pr.hometown), horsegpt_read.ent_state(pr.hometown), greatest(f.results, coalesce(pr.rows,0))::int, null, 0,
  jsonb_build_object('listed_in', to_jsonb(f.srcs), 'fill_20261216k', true) || case when pr.id is not null then jsonb_build_object('prca', jsonb_build_array(pr.id)) else '{}'::jsonb end
from f_p f left join f_prca pr on pr.n = f.n
on conflict (slug) do nothing;

create temp table f_h as
select g.n, (array_agg(g.nm order by g.rows desc))[1] nm, max(g.rows)::int results, array_agg(distinct g.src order by g.src) srcs
from g_n g
where g.k = 'h' and g.n ~ '[a-z]' and length(g.n) >= 2
  and not exists (select 1 from horsegpt_read.ent_horse h where h.name_norm = g.n)
  and horsegpt_read.ent_junk_horse_rule(g.nm) is null
group by g.n;

insert into horsegpt_read.ent_horse (slug, name, name_norm, results, money, sales, offspring, is_sire, is_dam, sources)
select left(md5('name:'||f.n||':'),12), horsegpt_read.ent_disp(f.nm), f.n, f.results, null, 0, 0, false, false,
  jsonb_build_object('listed_in', to_jsonb(f.srcs), 'fill_20261216k', true)
from f_h f
on conflict (slug) do nothing;

select 'added_people' what, count(*) from horsegpt_read.ent_person where sources ? 'fill_20261216k'
union all select 'added_people_prca', count(*) from horsegpt_read.ent_person where sources ? 'fill_20261216k' and sources ? 'prca'
union all select 'added_horses', count(*) from horsegpt_read.ent_horse where sources ? 'fill_20261216k';
commit;

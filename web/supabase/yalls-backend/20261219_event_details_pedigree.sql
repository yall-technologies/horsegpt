-- Add-only (Dec 19 2026): fill the field gaps found in the SaddleBook / NBHA / BarrelEntryPro audit.
-- New tables only; nothing existing is changed. Undo: UNDO_20261219_event_details_pedigree.sql.
-- 1) barrel_db.event_details: one row per event with producer, producer website, place and dates.
-- 2) barrel_db.run_extras: per-run fields barrel_db.results has no column for (registered flag, division, course).
-- 3) barrel_db.horse_pedigree_links: horse_key -> merged horse record (sire, dam, dam sire, breed, foal year),
--    only where exactly one merged horse has that name; match_method says so.

create table barrel_db.event_details (
  source_event_id text primary key, source text not null, event_name text, producer text,
  producer_website text, producer_listing text, producer_match text, venue text, city text, state text,
  dates_text text, start_date text, end_date text, entry_fee text, added_money text,
  source_url text, loaded_at timestamptz not null default now());

insert into barrel_db.event_details (source_event_id, source, event_name, producer, producer_website,
  producer_listing, producer_match, venue, city, state, dates_text, start_date, end_date, entry_fee,
  added_money, source_url)
select 'sb-' || e.event_id, 'SaddleBook', e.name, e.producer, b.website, b.slug,
       case when b.slug is not null then 'exact name, one business listing' end,
       e.venue, e.city, e.state, e.dates, e.start_date, e.end_date, e."entry fees", e."added money", e.source_url
from (select distinct on (event_id) * from raw.saddlebook_events order by event_id, row_number) e
left join lateral (select x.slug, x.website from horsegpt_read.businesses x
                   where lower(x.name) = lower(e.producer) and coalesce(x.hidden, false) = false
                     and (select count(*) from horsegpt_read.businesses y
                          where lower(y.name) = lower(e.producer) and coalesce(y.hidden, false) = false) = 1) b on true;

insert into barrel_db.event_details (source_event_id, source, event_name, producer, city, state,
  dates_text, start_date, source_url)
select 'nbha-idx-' || md5(i.show_name), 'NBHA', i.show_name, 'NBHA',
       nullif(trim(split_part(i.place, ',', 1)), ''), nullif(trim(split_part(i.place, ',', 2)), ''),
       i.dates, i.show_year::text, coalesce(i.results_url, i.source_url)
from raw.nbha_show_index i
on conflict (source_event_id) do nothing;

insert into barrel_db.event_details (source_event_id, source, event_name, producer, venue, city, state,
  start_date, source_url)
select distinct on (r.event_id) 'bep-' || r.event_id, 'BarrelEntryPro', r.event_name, null, r.venue, r.city,
       r.state, r.event_date, r.source_url
from raw.barrelentrypro_runs r order by r.event_id
on conflict (source_event_id) do nothing;

insert into barrel_db.event_details (source_event_id, source, event_name, producer, start_date, source_url)
select distinct on (source_event_id) source_event_id, 'NBHA', event_name, 'NBHA', standing_year, source_url
from barrel_db.results where source_view = 'nbha_show_results'
order by source_event_id
on conflict (source_event_id) do nothing;

create table barrel_db.run_extras (
  source_result_id text primary key, registered boolean, division text, course_id text, go_round text,
  loaded_at timestamptz not null default now());

insert into barrel_db.run_extras (source_result_id, registered, division, course_id, go_round)
select 'sb-' || r.event_id || '-' || coalesce(r.course_id, '0') || '-' || r.row_number,
       case r.registered when 'true' then true when 'false' then false end, r.division, r.course_id, r."go/round"
from raw.saddlebook_results r
on conflict (source_result_id) do nothing;

create table barrel_db.horse_pedigree_links (
  horse_key text primary key, ent_horse_slug text not null, sire_name text, dam_name text,
  dam_sire_name text, breed text, foal_year integer, match_method text not null,
  loaded_at timestamptz not null default now());

insert into barrel_db.horse_pedigree_links (horse_key, ent_horse_slug, sire_name, dam_name, dam_sire_name,
  breed, foal_year, match_method)
select k.horse_key, h.slug, h.sire_name, h.dam_name, h.dam_sire_name, h.breed, case when h.foal_year::text ~ '^[0-9]{4}$' then h.foal_year::text::integer end,
       'exact name, one merged horse with that name'
from (select distinct horse_key from barrel_db.results
      where source_view in ('saddlebook_full', 'nbha_show_results') and horse_key is not null) k
join (select replace(name_norm, ' ', '') sq, min(slug) slug from horsegpt_read.ent_horse
      group by 1 having count(*) = 1) u on u.sq = replace(k.horse_key, ' ', '')
join horsegpt_read.ent_horse h on h.slug = u.slug
where h.sire_name is not null or h.dam_name is not null;

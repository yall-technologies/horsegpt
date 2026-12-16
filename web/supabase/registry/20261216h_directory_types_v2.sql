-- HorseGPT business directory: types v2 with website text, clean disciplines, more services (yalls-backend). 2026-12-16.
-- Kinnon 06:43 UTC: "ok do that and make it better" (+ disciplines for trainers and breeders, services as filters,
-- use website text where a site exists).
--
-- PLAIN-ENGLISH SUMMARY
--   * Home page of every listing with a website was read once by a plain script (fetch_site_text.py: robots.txt
--     respected, one visit per web host). Page title + description are kept in horsegpt_read.listing_site (no full
--     page text is stored in the database). The sort script then ran again with that text.
--   * main_type / type_tags / type_basis replaced with the new answer (listing_type reloaded).
--   * disciplines becomes a clean list of riding disciplines (Barrel racing, Roping, Reining, Cutting, Reined cow horse,
--     Dressage, Hunter/jumper, Eventing, Racing, Gaited horses, ...). The old list mixed in services such as
--     "Boarding" and "Lessons"; those are business types and services now.
--   * services gains what the name, description and website say the business offers (Boarding, Lessons, Training,
--     Clinics, Camps, Leasing, Breeding, Foaling, Horses for sale, Trail rides, Arena rental, Layover stabling,
--     Rehab and layup, ...). Nothing already there is removed.
--
-- BACKUP (first, in this file): horsegpt_read.businesses_bak_20261216h. Earlier backup businesses_bak_20261216g stays.
-- UNDO: UNDO_20261216h_directory_types_v2.sql
-- Run from the MacBook: ~/roping_load/pg.sh -1 -f 20261216h_directory_types_v2.sql  (types.csv + site.csv in the folder)

set statement_timeout = '25min';

create table horsegpt_read.businesses_bak_20261216h as select * from horsegpt_read.businesses;
revoke all on horsegpt_read.businesses_bak_20261216h from public, anon, authenticated;
create table horsegpt_read.listing_type_bak_20261216h as select * from horsegpt_read.listing_type;
revoke all on horsegpt_read.listing_type_bak_20261216h from public, anon, authenticated;

-- 1) website facts (title and description only)
create table if not exists horsegpt_read.listing_site (
  listing_id text primary key,
  status text not null,            -- ok, error, robots_no, not_html, skipped
  final_url text,
  title text,
  meta text,
  shared_host boolean not null default false,  -- chain site shared by many listings
  fetched_at timestamptz
);
alter table horsegpt_read.listing_site enable row level security;
revoke all on horsegpt_read.listing_site from public, anon, authenticated;
truncate horsegpt_read.listing_site;
\copy horsegpt_read.listing_site (listing_id, status, final_url, title, meta, shared_host, fetched_at) from 'site.csv' csv header

-- 2) new answer
create temp table t_new (listing_id text primary key, main_type text, type_tags text[], type_basis text, type_score numeric,
  disciplines text[], services_found text[], site_status text);
\copy t_new from 'types.csv' csv header

do $$
declare n_missing bigint; n_bad bigint;
begin
  select count(*) into n_missing from horsegpt_read.businesses b where not exists (select 1 from t_new t where t.listing_id = b.listing_id);
  select count(*) into n_bad from t_new
   where main_type not in ('vet','farrier','dentist','bodywork','trainer','lessons','trail_rides','sales_auction','boarding_barn',
     'breeder','feed_store','tack_store','trailer_dealer','hauler','venue','club','rescue','trail_park','guest_ranch',
     'therapy_riding','insurance','photographer','farm_ranch','non_horse','other','unsure');
  if n_missing > 0 or n_bad > 0 then raise exception 'types.csv does not fit: % missing, % unknown types', n_missing, n_bad; end if;
end $$;

update horsegpt_read.listing_type l
   set main_type = t.main_type, type_tags = t.type_tags, type_basis = t.type_basis, type_score = t.type_score, typed_at = now()
  from t_new t where t.listing_id = l.listing_id;

update horsegpt_read.businesses b
   set main_type = t.main_type,
       type_tags = t.type_tags,
       type_basis = t.type_basis,
       disciplines = coalesce(t.disciplines, '{}'),
       services = (select coalesce(array_agg(distinct x order by x), '{}') from unnest(b.services || coalesce(t.services_found, '{}')) x)
  from t_new t where t.listing_id = b.listing_id;

-- 3) service tags for clear service types (same rule as 20261216g step 3)
with m(t, s) as (values ('vet','Veterinary'), ('farrier','Farrier'), ('dentist','Dentist'),
  ('bodywork','Chiropractic and bodywork'), ('hauler','Hauling'), ('insurance','Insurance'), ('rescue','Rescue'))
update horsegpt_read.businesses b
   set services = (select array_agg(distinct x order by x) from unnest(b.services || array[m.s]) x)
  from m
 where b.main_type = m.t and not (b.services @> array[m.s]) and coalesce(b.type_basis, '') not like 'weak:%';

-- Proof
select main_type, count(*) from horsegpt_read.businesses where not hidden group by 1 order by 2 desc;
select d, count(*) from horsegpt_read.businesses, unnest(disciplines) d where not hidden group by d order by 2 desc;
select s, count(*) from horsegpt_read.businesses, unnest(services) s where not hidden group by s order by 2 desc;
select status, count(*) from horsegpt_read.listing_site group by 1 order by 2 desc;

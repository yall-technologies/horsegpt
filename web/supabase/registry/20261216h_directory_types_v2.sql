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

-- 4) map takes the same discipline filter as the list (trainers and breeders by discipline on the map too)
create index if not exists businesses_disciplines_idx on horsegpt_read.businesses using gin (disciplines) where not hidden;
drop function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text);
create function public.horsegpt_business_map(p_key text, p_south double precision, p_west double precision,
  p_north double precision, p_east double precision, p_q text default null, p_state text default null,
  p_kind text default null, p_group text default null, p_service text default null, p_open_only boolean default false,
  p_limit integer default 1500, p_type text default null, p_discipline text default null)
returns table (listing_id text, slug text, name text, page_kind text, city text, state text, lat double precision,
               lng double precision, geo_precision text, google_rating numeric, closed boolean, main_type text, total bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(lower(replace(replace(btrim(coalesce(p_q, '')), '%', ''), '_', '')), '');
  v_type text := nullif(btrim(coalesce(p_type, '')), '');
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  return query
    select b.listing_id, b.slug, b.name, b.page_kind, b.city, b.state, b.lat, b.lng, b.geo_precision, b.google_rating, b.closed,
           b.main_type, count(*) over ()
    from horsegpt_read.businesses b
    where not b.hidden and b.lat is not null
      and b.lat between least(p_south, p_north) and greatest(p_south, p_north)
      and (case when p_west <= p_east then b.lng between p_west and p_east else (b.lng >= p_west or b.lng <= p_east) end)
      and (v_q is null or lower(b.name) like '%' || v_q || '%' or lower(coalesce(b.city, '')) = v_q)
      and (p_state is null or b.state = upper(p_state))
      and (p_kind is null or b.page_kind = p_kind)
      and (p_group is null or b.listing_group = p_group)
      and (p_service is null or b.services @> array[p_service])
      and (v_type is null or b.main_type = v_type or b.type_tags @> array[v_type])
      and (p_discipline is null or b.disciplines @> array[p_discipline])
      and (not coalesce(p_open_only, false) or not b.closed)
    order by (v_type is not null and b.main_type = v_type) desc, (b.listing_group = 'equine') desc,
             (b.geo_precision = 'street') desc, coalesce(b.google_reviews, 0) desc, b.listing_id
    limit least(greatest(coalesce(p_limit, 1500), 1), 2500);
end $$;
revoke all on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text) from public, anon, authenticated;
grant execute on function public.horsegpt_business_map(text, double precision, double precision, double precision, double precision, text, text, text, text, text, boolean, integer, text, text) to anon, service_role;
notify pgrst, 'reload schema';

-- Proof
select main_type, count(*) from horsegpt_read.businesses where not hidden group by 1 order by 2 desc;
select d, count(*) from horsegpt_read.businesses, unnest(disciplines) d where not hidden group by d order by 2 desc;
select s, count(*) from horsegpt_read.businesses, unnest(services) s where not hidden group by s order by 2 desc;
select status, count(*) from horsegpt_read.listing_site group by 1 order by 2 desc;

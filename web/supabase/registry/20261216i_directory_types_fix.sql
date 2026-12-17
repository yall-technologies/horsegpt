-- HorseGPT business directory: fix wrong types + mark dead websites (yalls-backend). 2026-12-16.
-- Coordinator ask 07:48Z (from directory v2 grade 89/100): non-horse businesses that only have "horse" in their
-- name (resorts, hotels, trucking, mobile bars, metal works, vacation rentals) were sorted as horse businesses.
--
-- PLAIN-ENGLISH SUMMARY
--   * The sort script (classify_types.py) now says "Other business" when ONLY the name says horse and Google's
--     first type is plainly not a horse business (hotel, resort, trucking, caterer, bar, metal shop...), or the
--     name is a "horse" idiom plus a non-horse word ("Iron Horse Resort", "Dark Horse Metal Works").
--     Names with real horse words (equine, saddle, quarter horses, boarding, barrel...) are never moved.
--   * Associations/societies are a club even when Google calls them a breeder; "training" in the name beats breeder.
--   * main_type / type_tags / type_basis / disciplines / breeds replaced with the new answer (listing_type too).
--     services = what the listing had before v2 (backup businesses_bak_20261216h) + what the new answer finds,
--     so a listing that is now "Other" no longer carries horse services it got only from its old wrong type.
--   * website_dead (new column): true only where the website's domain does not exist (DNS lookup failed when read on
--     Dec 16 AND again on re-check). Timeouts, SSL errors, 403/404 are NOT marked. The listing page shows those
--     sites as plain text "not reachable when checked Dec 16" instead of a link. The address itself is kept.
--
-- BACKUP (first, in this file): horsegpt_read.businesses_bak_20261216i + listing_type_bak_20261216i.
-- UNDO: UNDO_20261216i_directory_types_fix.sql
-- Run from the MacBook: ~/roping_load/pg.sh -1 -f 20261216i_directory_types_fix.sql  (types.csv + dead_sites.csv in the folder)

set statement_timeout = '25min';

-- 1) backup
create table horsegpt_read.businesses_bak_20261216i as select * from horsegpt_read.businesses;
revoke all on horsegpt_read.businesses_bak_20261216i from public, anon, authenticated;
create table horsegpt_read.listing_type_bak_20261216i as select * from horsegpt_read.listing_type;
revoke all on horsegpt_read.listing_type_bak_20261216i from public, anon, authenticated;

-- 2) new answer
create temp table t_new (listing_id text primary key, main_type text, type_tags text[], type_basis text, type_score numeric,
  disciplines text[], services_found text[], site_status text, breeds text[]);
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
       breeds = coalesce(t.breeds, '{}'),
       services = (select coalesce(array_agg(distinct x order by x), '{}')
                     from unnest(coalesce(k.services, '{}') || coalesce(t.services_found, '{}')) x)
  from t_new t
  left join horsegpt_read.businesses_bak_20261216h k on k.listing_id = t.listing_id
 where t.listing_id = b.listing_id;

-- 3) service tags for clear service types (same rule as 20261216g/h step 3)
with m(t, s) as (values ('vet','Veterinary'), ('farrier','Farrier'), ('dentist','Dentist'),
  ('bodywork','Chiropractic and bodywork'), ('hauler','Hauling'), ('insurance','Insurance'), ('rescue','Rescue'))
update horsegpt_read.businesses b
   set services = (select array_agg(distinct x order by x) from unnest(b.services || array[m.s]) x)
  from m
 where b.main_type = m.t and not (b.services @> array[m.s]) and coalesce(b.type_basis, '') not like 'weak:%';

-- 4) dead websites (domain gone)
alter table horsegpt_read.businesses add column if not exists website_dead boolean not null default false;
create temp table t_dead (listing_id text, url text, host text, result text);
\copy t_dead from 'dead_sites.csv' csv header
update horsegpt_read.businesses b set website_dead = true
  from t_dead d where d.listing_id = b.listing_id and d.result = 'dns_gone';

-- 5) listing page returns website_dead
drop function public.horsegpt_business_get(text, text);
create function public.horsegpt_business_get(p_key text, p_slug text)
 returns table(listing_id text, slug text, name text, type_label text, page_kind text, disciplines text[], city text, state text, website text, phones text[], emails text[], address text, hours text, links jsonb, description text, listing_group text, google_rating numeric, google_reviews integer, closed boolean, google_as_of date, services text[], people jsonb, lat double precision, lng double precision, geo_precision text, main_type text, type_tags text[], breeds text[], website_dead boolean)
 language plpgsql stable security definer set search_path to ''
as $function$
declare v_id text;
begin
  if not horsegpt_read.ok(p_key) then raise exception 'not allowed' using errcode = '42501'; end if;
  v_id := horsegpt_read.resolve_listing(p_slug);
  return query
    select b.listing_id, b.slug, b.name, b.type_label, b.page_kind, b.disciplines, b.city, b.state, b.website,
           b.phones, b.emails, b.address, b.hours, b.links, b.description, b.listing_group,
           b.google_rating, b.google_reviews, b.closed,
           (select g.as_of from horsegpt_read.listing_google g where g.listing_id = b.listing_id),
           b.services,
           coalesce((select jsonb_agg(jsonb_build_object('name', p.nm, 'role', p.role) order by p.nm)
             from (select distinct on (lower(btrim(bp.person_name)))
                          left(btrim(bp.person_name), 80) nm,
                          left(initcap(replace(coalesce(nullif(bp.role_norm, ''), nullif(bp.role_title, ''), 'staff'), '_', ' ')), 60) role
                     from raw.business_people bp
                    where (bp.business_source_id = b.listing_id
                           or bp.business_source_id in (select m.dup_id from horsegpt_read.listing_merge m where m.keep_id = b.listing_id))
                      and char_length(btrim(coalesce(bp.person_name, ''))) between 3 and 80
                    order by lower(btrim(bp.person_name))
                    limit 12) p), '[]'::jsonb),
           b.lat, b.lng, b.geo_precision, b.main_type, b.type_tags, b.breeds, b.website_dead
    from horsegpt_read.businesses b
    where not b.hidden and b.listing_id = v_id
    limit 1;
end $function$;
revoke all on function public.horsegpt_business_get(text, text) from public;
grant execute on function public.horsegpt_business_get(text, text) to anon, service_role;

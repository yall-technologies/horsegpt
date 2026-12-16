-- Directory map pins, second pass (yalls-backend, applied 2026-12-16 09:01:30Z from the MacBook, thread "Finish directory map pins and tests").
-- Only listings with no pin yet; points come from each listing's own public address or town (geo2.csv made by
-- web/scripts/directory/geocode2.py: Census Geocoder, Census 2024 Gazetteer, GeoNames postal). Result: 1,152 pins
-- (street 194, zip 113, town 845); 202 of them on shown listings. geo2.csv sha256 371944d8dbe082a6...
-- Run: cd ~/directory_load/geo && ~/roping_load/pg.sh -1 -f apply_pins2.sql
\set ON_ERROR_STOP on
set statement_timeout = '10min';
create table if not exists horsegpt_read.businesses_bak_20261216m as
  select listing_id, lat, lng, geo_precision, geo_source from horsegpt_read.businesses where lat is null;
create temp table geo2 (listing_id text primary key, lat double precision, lng double precision, precision text, source text);
\copy geo2 from 'geo2.csv' csv header
select count(*) as geo2_rows, count(*) filter (where b.lat is null) as will_fill
  from geo2 g join horsegpt_read.businesses b using (listing_id);
update horsegpt_read.businesses b
   set lat = g.lat, lng = g.lng, geo_precision = g.precision, geo_source = g.source || '_20261216m'
  from geo2 g
 where b.listing_id = g.listing_id and b.lat is null
   and g.lat between -15 and 72 and g.lng between -180 and -60;
select geo_precision, count(*) from horsegpt_read.businesses where geo_source like '%_20261216m' group by 1 order by 1;
select count(*) filter (where lat is null and hidden is not true) as shown_still_no_pin from horsegpt_read.businesses;

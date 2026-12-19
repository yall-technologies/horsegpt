-- Complete records, part 7 (Dec 19 2026): undo the old "name with no town" shortcut on live data.
-- Before part 6, a venue name with no town was linked to the one place with that name, even when that place is
-- in a town (live: 73 source rows on 9 places, via 9 town-less keys). Part 6 stops that for new rows; this file
-- backs up those links, the values they added and the 9 keys, removes them, and reruns the fill job so each
-- such row gets its own name-only place plus an Admin review row. Run after part 6.
-- Changes live rows (deletes), so it needs Kinnon's yes. Undo: UNDO_20261219_records_7_townless_links.sql.
drop table if exists pg_temp.towned, pg_temp.bad_keys, pg_temp.bad_rows;
create temp table towned as  -- same "has a town" rule as refresh_places in part 6
  select records.place_of(place_id) place_id from records.place_keys where split_part(key, '|', 3) <> ''
  union select records.place_of(entity_id) from records.field_values
   where entity_kind = 'place' and field_key = 'city' and nullif(trim(value), '') is not null;
create temp table bad_keys as
  select k.key, k.place_id from records.place_keys k
  where k.key like '%||%' and records.place_of(k.place_id) in (select place_id from towned);
create temp table bad_rows as
  select m.src_table, m.ref, b.place_id from records.venue_mentions m
  join bad_keys b on b.key = records.name_town_key(m.name, m.city, m.state)
  join records.place_links l on l.src_table = m.src_table and l.ref = m.ref and l.place_id = b.place_id
  where nullif(trim(m.city), '') is null;

create table if not exists records.bak_20261219_townless_keys as
  select k.* from records.place_keys k where k.key in (select key from bad_keys);
create table if not exists records.bak_20261219_townless_links as
  select l.* from records.place_links l join bad_rows r on r.src_table = l.src_table and r.ref = l.ref;
create table if not exists records.bak_20261219_townless_values as
  select v.* from records.field_values v join bad_rows r
    on r.src_table = v.src_table and r.ref = v.ref and v.entity_kind = 'place' and v.entity_id = r.place_id;

do $$
begin
  if exists (select 1 from bad_rows r where not exists (select 1 from records.bak_20261219_townless_links b
             where b.src_table = r.src_table and b.ref = r.ref)) then
    raise exception 'a link to be removed is not in the backup; stopping';
  end if;
end $$;

delete from records.field_values v using bad_rows r
 where r.src_table = v.src_table and r.ref = v.ref and v.entity_kind = 'place' and v.entity_id = r.place_id;
delete from records.place_links l using bad_rows r where r.src_table = l.src_table and r.ref = l.ref;
delete from records.place_keys k using bad_keys b where b.key = k.key;
select records.refresh_places();
select records.refresh_asks();

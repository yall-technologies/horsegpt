-- Add-only (Dec 19 2026): barrel_db.event_address_parts splits each venue in barrel_db.event_addresses
-- ("Name, street, city, ST 12345, USA" as written in Kinnon's TDC sheet) into its parts.
-- Read from the end: country, then "ST zip", then city, then street; the first part is the venue name.
-- A venue with no "ST 12345" part (e.g. "Castle Dale, Utah") keeps only venue_name and parse_ok = false.
-- Nothing existing is changed. Undo: UNDO_20261219_event_address_parts.sql.
create table barrel_db.event_address_parts (
  source_event_id text not null,
  source text not null,
  venue_raw text not null,
  venue_name text,
  street_address text,
  city text,
  state text,
  zip text,
  country text,
  parse_ok boolean not null,
  source_url text not null,
  pulled_at timestamptz not null,
  primary key (source_event_id, source)
);

with parts as (
  select a.*, array(select trim(x) from unnest(string_to_array(a.venue, ',')) x) p
  from barrel_db.event_addresses a
  where a.venue is not null
), located as (
  select *, (select max(i) from generate_subscripts(p, 1) i where p[i] ~ '^[A-Z]{2} \d{5}(-\d{4})?$') sz
  from parts
)
insert into barrel_db.event_address_parts
  (source_event_id, source, venue_raw, venue_name, street_address, city, state, zip, country, parse_ok, source_url, pulled_at)
select source_event_id, source, venue, p[1],
       case when sz >= 3 and p[sz - 2] is distinct from p[1] or sz >= 4 then p[sz - 2] end,
       case when sz >= 2 then p[sz - 1] end,
       case when sz is not null then split_part(p[sz], ' ', 1) end,
       case when sz is not null then split_part(p[sz], ' ', 2) end,
       case when sz is not null and sz < cardinality(p) then p[cardinality(p)] end,
       sz is not null, source_url, pulled_at
from located
on conflict do nothing;

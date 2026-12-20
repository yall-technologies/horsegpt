-- Add-only (Dec 19 2026): complete records, part 2 of 3. One record per venue (place), built from every
-- source that names a venue, so a field one source has (street, ZIP) fills the same place everywhere.
-- Example: one entry app says "Taylor County Expo Center, Abilene TX", another has its street address:
-- both link to one place, and every event held there shows the full address, with each value's source and date.
-- Inputs keep growing (new site loads): records.refresh_places() is safe to re-run and picks up new rows.
-- Writes only inside schema records. Undo: UNDO_20261219_records.sql.

create table records.state_codes (name text primary key, code text not null);
insert into records.state_codes (name, code) values
  ('alabama','AL'),('alaska','AK'),('arizona','AZ'),('arkansas','AR'),('california','CA'),('colorado','CO'),
  ('connecticut','CT'),('delaware','DE'),('florida','FL'),('georgia','GA'),('hawaii','HI'),('idaho','ID'),
  ('illinois','IL'),('indiana','IN'),('iowa','IA'),('kansas','KS'),('kentucky','KY'),('louisiana','LA'),
  ('maine','ME'),('maryland','MD'),('massachusetts','MA'),('michigan','MI'),('minnesota','MN'),
  ('mississippi','MS'),('missouri','MO'),('montana','MT'),('nebraska','NE'),('nevada','NV'),
  ('new hampshire','NH'),('new jersey','NJ'),('new mexico','NM'),('new york','NY'),('north carolina','NC'),
  ('north dakota','ND'),('ohio','OH'),('oklahoma','OK'),('oregon','OR'),('pennsylvania','PA'),
  ('rhode island','RI'),('south carolina','SC'),('south dakota','SD'),('tennessee','TN'),('texas','TX'),
  ('utah','UT'),('vermont','VT'),('virginia','VA'),('washington','WA'),('west virginia','WV'),
  ('wisconsin','WI'),('wyoming','WY'),('alberta','AB'),('british columbia','BC'),('manitoba','MB'),
  ('ontario','ON'),('saskatchewan','SK'),('quebec','QC');

create function records.state_code(t text) returns text language sql stable as $$
  select case when t is null or trim(t) = '' then null
              when trim(t) ~* '^[a-z]{2}$' then upper(trim(t))
              else coalesce((select code from records.state_codes where name = lower(trim(t))), trim(t)) end $$;

create function records.try_ts(t text) returns timestamptz language plpgsql immutable as $$
begin return nullif(t, '')::timestamptz; exception when others then return null; end $$;

-- Same-name key: "The Abilene Events Centre" and "Abilene Event Ctr" give the same key. Word swaps live in
-- records.name_words so new ones are rows, not code.
create table records.name_words (word text primary key, becomes text not null);
insert into records.name_words (word, becomes) values
  ('the', ''), ('and', ''), ('events', 'event'), ('centre', 'center'), ('ctr', 'center'), ('cntr', 'center'),
  ('co', 'county'), ('cty', 'county'), ('fgrds', 'fairgrounds'), ('fairground', 'fairgrounds'),
  ('exposition', 'expo'), ('assn', 'association'),
  ('arenas', 'arena'), ('eq', 'equestrian'), ('ranches', 'ranch');

create function records.name_key(t text) returns text language sql stable as $$
  select nullif(trim(regexp_replace(string_agg(coalesce(w.becomes, x.word), ' ' order by x.n), ' +', ' ', 'g')), '')
  from unnest(regexp_split_to_array(trim(regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g')), ' '))
       with ordinality x(word, n)
  left join records.name_words w on w.word = x.word $$;

-- Split "Name, street, city, ST 12345, country" (or "City, ST") into parts. A first part that starts
-- with a number is a street, not a name. A bare "City, ST" has no venue name.
create function records.split_address(t text, out name text, out street text, out city text,
  out state text, out zip text, out country text) language plpgsql stable as $$
declare p text[]; sz int; n int;
begin
  if t is null or trim(t) = '' then return; end if;
  p := array(select trim(x) from unnest(string_to_array(replace(t, '|', ','), ',')) x where trim(x) <> '');
  n := cardinality(p);
  if n = 0 then return; end if;
  select max(i) into sz from generate_subscripts(p, 1) i
   where i >= 2 and (upper(split_part(p[i], ' ', 1)) in (select s.code from records.state_codes s)
                     and p[i] ~* '^[a-z]{2}( [0-9]{5}(-[0-9]{4})?)?$'
                     or lower(regexp_replace(p[i], ' [0-9-]+$', '')) in (select s.name from records.state_codes s));
  if sz is null then
    if p[1] ~ '^[0-9]' then street := p[1]; else name := p[1]; end if;
    return;
  end if;
  state := records.state_code(regexp_replace(p[sz], ' [0-9-]+$', ''));
  zip := substring(p[sz] from '[0-9]{5}(?:-[0-9]{4})?');
  city := p[sz - 1];
  if sz < n then country := p[n]; end if;
  if sz >= 3 then
    if p[1] ~ '^[0-9]' then street := p[1]; else name := p[1]; end if;
    if sz - 2 > 1 then street := p[sz - 2]; end if;
  end if;
end $$;

-- Page address key: "https://www.site.com/events/5/" and "site.com/events/5" match.
create function records.url_key(t text) returns text language sql immutable as $$
  select nullif(trim(trailing '/' from regexp_replace(lower(split_part(trim(coalesce(t, '')), ' ', 1)),
    '^https?://(www\.)?', '')), '') $$;

-- Every venue mention in every source, one row per source row, with the event's page and date so the
-- same event seen in two sources can share what either one knows. New sources: add a union branch here.
create view records.venue_mentions as
with m as (
  select 'raw.events' src_table, lower(source_platform) source, coalesce(event_id, row_number::text) ref,
         venue v, venue_address st, arena, city, state, null::text zip, null::text country, name event_name,
         start_date, source_url event_url, source_url, records.try_ts(scraped_at) pulled_at from raw.events
  union all select 'raw.tdc_events', 'tdc_sheet', row_number::text, venue, null, null, city, state, null, null,
         event_name, start_date, source_urls, source_url, pulled_at from raw.tdc_events
  union all select 'barrel_db.event_address_parts', lower(source), source_event_id, venue_name, street_address, null,
         city, state, zip, country, null, null,
         case when source_event_id like 'sb-%' then 'saddlebook.com/events/' || substr(source_event_id, 4) end,
         source_url, pulled_at from barrel_db.event_address_parts
  union all select 'barrel_db.event_details', lower(source), source_event_id, venue, null, null, city, state, null, null,
         event_name, start_date, source_url, source_url, loaded_at from barrel_db.event_details
  union all select 'raw.arena_saddl_events', lower(source_platform), coalesce(event_id, row_number::text), venue,
         venue_address, arena, city, state, null, country, name, start_date, source_url, source_url,
         records.try_ts(scraped_at) from raw.arena_saddl_events
  union all select 'raw.split_timing_events', lower(source_platform), coalesce(event_id, row_number::text), venue, null, null,
         city, state, null, nullif(country, ''), name, start_date, source_url, source_url, records.try_ts(scraped_at)
         from raw.split_timing_events
  union all select 'raw.saddlebook_events', 'saddlebook', coalesce(event_id, row_number::text), venue, null, null, city, state,
         null, null, name, start_date, source_url, source_url, null from raw.saddlebook_events
  union all select 'raw.barrelentrypro_events', 'barrelentrypro', event_id, venue, street_address, null, null, null, null, null,
         null, null, source_url, source_url, pulled_at from raw.barrelentrypro_events
  union all select 'raw.au_events', lower(source_platform), coalesce(event_id, row_number::text), venue, venue_address, arena,
         city, state, null, country, name, start_date, source_url, source_url, records.try_ts(scraped_at) from raw.au_events
  union all select 'raw.sgp_brasil_events', lower(source_platform), coalesce(event_id, row_number::text), venue, venue_address,
         arena, city, state, null, null, name, start_date, source_url, source_url, records.try_ts(scraped_at)
         from raw.sgp_brasil_events
  union all select 'raw.bpitaly_events', lower(source_platform), coalesce(event_id, row_number::text), venue, venue_address,
         null, city, state, null, country, name, start_date, source_url, source_url, records.try_ts(scraped_at)
         from raw.bpitaly_events
  union all select 'raw.ncha_italy_events', lower(source_platform), coalesce(event_id, row_number::text), venue, null, null,
         city, state, null, country, name, start_date, source_url, source_url, records.try_ts(scraped_at)
         from raw.ncha_italy_events
)
select m.src_table, coalesce(m.source, 'unknown') source, m.ref, m.event_name, m.start_date,
       records.url_key(m.event_url) event_url_key,
       case when records.name_key(m.event_name) is not null and nullif(m.start_date, '') is not null
            then records.name_key(m.event_name) || '|' || left(m.start_date, 10) end event_name_key,
       m.source_url, m.pulled_at,
       case when records.name_key(a.name) is distinct from records.name_key(coalesce(nullif(m.city, ''), a.city))
            then a.name end name, coalesce(a.street, b.street, case when m.st !~ ',' and m.st ~ '^[0-9]' then m.st end) street,
       coalesce(nullif(m.city, ''), a.city, b.city) city,
       coalesce(records.state_code(m.state), a.state, b.state) state,
       coalesce(nullif(m.zip, ''), a.zip, b.zip) zip,
       coalesce(nullif(m.country, ''), a.country, b.country) country, nullif(m.arena, '') arena
from m
cross join lateral records.split_address(m.v) a
cross join lateral records.split_address(case when m.st ~ ',' then m.st end) b;

create table records.places (
  id bigint generated always as identity primary key, merged_into bigint references records.places(id),
  created_at timestamptz not null default now());

-- Every key that points at a place: same name in the same town, or same street in the same town.
create table records.place_keys (
  key text primary key, place_id bigint not null references records.places(id), kind text not null
  check (kind in ('name', 'street')), created_at timestamptz not null default now());

-- Each source row's venue, linked to its place (events inherit the place's full address from here).
create table records.place_links (
  src_table text not null, ref text not null, source text not null, place_id bigint not null references records.places(id),
  method text not null, score numeric not null, linked_at timestamptz not null default now(),
  primary key (src_table, ref));

-- Every value from every source, never overwritten: source, link, read date and how it was matched.
create table records.field_values (
  id bigint generated always as identity primary key, entity_kind text not null, entity_id bigint not null,
  field_key text not null, value text not null, value_key text not null, source text not null,
  src_table text not null, ref text not null, source_url text, pulled_at timestamptz, method text not null,
  is_public_record boolean not null, added_by text, created_at timestamptz not null default now(),
  unique (entity_kind, entity_id, field_key, src_table, ref));
create index field_values_entity on records.field_values (entity_kind, entity_id, field_key);

-- Near-same names in the same town: sure ones merge on their own, unsure ones wait for review.
create table records.place_merge_review (
  place_a bigint not null references records.places(id), place_b bigint not null references records.places(id),
  score numeric not null, status text not null default 'review'
  check (status in ('auto_merged', 'review', 'accepted', 'rejected')),
  reviewed_by text, reviewed_at timestamptz, created_at timestamptz not null default now(),
  primary key (place_a, place_b));

create function records.place_of(p bigint) returns bigint language sql stable as $$
  with recursive up(id, nxt) as (select id, merged_into from records.places where id = p
    union all select pl.id, pl.merged_into from records.places pl join up on pl.id = up.nxt)
  select id from up where nxt is null limit 1 $$;

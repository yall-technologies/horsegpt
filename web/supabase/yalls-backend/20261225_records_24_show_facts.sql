-- Event pages said nothing about who put a show on, though we hold it: names_events() read two lists (raw.events and WPRA's) and nine more were never
-- asked. 2,398 Brazilian shows had no name or date on their page. One table now holds what every list says about a show, matched on site and number:
-- name, dates, town, arena, address, producer and entry notes. BBR's shows come from its own show pages (scripts/loads/bbr_shows).
-- eBarrelRacing prints its producer's short name, arena and day only in its yearly lists. A show takes them when most of its runs stand under one
-- arena and producer there, by rider and exact time. Limits are in records.settings.
-- Runs after 20261225_records_23_show_numbers.sql, inside one transaction; load raw.bbr_shows after it and call horsegpt_read.names_events() again.
-- Changes no result. Undo: UNDO_20261225_records_24_show_facts.sql.
set local statement_timeout = 0;

create table raw.bbr_shows (
  row_uuid uuid primary key default gen_random_uuid(), event_id text not null unique, name text, dates text, start_date date, end_date date, city text, state text,
  venue text, address text, producer text, producer_person text, producer_address text, phone text, alt_phone text, email text, website text,
  added_money text, event_info text, source_url text, pulled_at timestamptz not null default now());
comment on table raw.bbr_shows is 'BBR''s own show pages, one row per show. The event page doesn''t show the producer''s address, second phone or email.';

create table horsegpt_read.list_shows (
  event_ref text primary key, arena text, producer text, first_day date, last_day date, runs integer not null, runs_there integer not null, found_at timestamptz not null default now());
comment on table horsegpt_read.list_shows is 'eBarrelRacing shows found in its yearly lists: the arena, producer and days most of their runs stand under.';

create table horsegpt_read.event_facts (
  id uuid primary key default gen_random_uuid(), platform text not null, event_ref text not null, name text, start_date date, end_date date, city text, state text,
  venue text, address text, producer text, details jsonb not null default '[]', source_url text, lists text[] not null, read_at timestamptz not null default now(),
  unique (platform, event_ref));
comment on table horsegpt_read.event_facts is 'What every event list we hold says about a show. Written every night by read_event_facts().';
alter table raw.bbr_shows enable row level security;
alter table horsegpt_read.list_shows enable row level security;
alter table horsegpt_read.event_facts enable row level security;
revoke all on raw.bbr_shows, horsegpt_read.list_shows, horsegpt_read.event_facts from public, anon, authenticated;

insert into records.settings (key, value, note) values
  ('list_show_runs', 10, 'an eBarrelRacing show takes its arena and producer from the yearly lists when at least this many of its runs stand there'),
  ('list_show_pct', 60, 'and at least this percent of its timed runs'),
  ('list_show_days', 10, 'the days a yearly list gives are left out when they span more days than this, or are further than this from the date the show has') on conflict (key) do nothing;

-- "3-14-24", "03-14-24" or "03/14/2024" as a date; null when it is no real day
create function horsegpt_read.us_day(p text) returns date language plpgsql immutable set search_path to '' as $f$
declare m text[] := regexp_match(btrim(p), '^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$');
begin
  return make_date(case when length(m[3]) = 2 then 2000 else 0 end + m[3]::int, m[1]::int, m[2]::int);
exception when others then return null;
end $f$;
-- "Sample Arena - 1 Sample St, Town" and "Sample Arena, 1 Sample St, Town" are a place and its address; "1 Sample St" is only an address
create function horsegpt_read.place_of(p text) returns text language sql immutable set search_path to '' as $f$
  select case when btrim(p) ~ '^\d' then null when p ~ '\d' then nullif(btrim(split_part(regexp_replace(p, '\s+-\s+|,\s*', '|'), '|', 1)), '') else nullif(btrim(p), '') end $f$;
create function horsegpt_read.pair(p_label text, p_says text) returns jsonb language sql immutable set search_path to '' as $f$
  select case when nullif(btrim(p_says), '') is null or p_says ~ '^\$?0*(\.0*)?$' then '[]'::jsonb else jsonb_build_array(jsonb_build_array(p_label, btrim(p_says))) end $f$;

create function horsegpt_read.read_list_shows() returns integer language plpgsql security definer set search_path to '' set work_mem to '128MB' as $f$
declare n integer; s jsonb := (select jsonb_object_agg(key, value) from records.settings where key like 'list_show%');
begin
  if to_regclass('barrel_db.ebr_combined_typed') is null then return 0; end if;
  drop table if exists pg_temp.ours, pg_temp.met;
  create temp table ours on commit drop as
    select distinct source_event_id ref, lower(btrim(rider_name)) rider, time_sec from barrel_db.results r
    where source_platform = 'eBarrelRacing' and dup_reason is null and time_sec between 12 and 60 and position(' ' in btrim(rider_name)) > 0
      and not exists (select 1 from horsegpt_read.list_shows l where l.event_ref = r.source_event_id);
  create temp table met on commit drop as
    select o.ref, o.rider, o.time_sec, nullif(btrim(t.arena), '') arena, nullif(btrim(t.producer_code), '') producer, horsegpt_read.us_day(t.event_date_raw) "day"
    from pg_temp.ours o join barrel_db.ebr_combined_typed t on lower(btrim(t.rider)) = o.rider and t.time_sec = o.time_sec;
  insert into horsegpt_read.list_shows (event_ref, arena, producer, first_day, last_day, runs, runs_there)
  select b.ref, case when b.arena = upper(b.arena) then initcap(b.arena) else b.arena end, b.producer, case when k.fits then d.first_day end, case when k.fits then d.last_day end, a.runs, b.runs
  from (select ref, count(*) runs from pg_temp.ours group by 1) a
  join (select ref, arena, producer, count(distinct (rider, time_sec)) runs, row_number() over best nth, lead(count(distinct (rider, time_sec))) over best next_runs
        from pg_temp.met where arena is not null group by ref, arena, producer
        window best as (partition by ref order by count(distinct (rider, time_sec)) desc, producer nulls last, arena)) b on b.ref = a.ref and b.nth = 1
  cross join lateral (select min(x."day") first_day, max(x."day") last_day from (select "day" from pg_temp.met m where m.ref = b.ref and m.arena = b.arena
    and m.producer is not distinct from b.producer and "day" is not null group by 1 having count(*) >= (s->>'list_show_runs')::int) x) d
  cross join lateral (select min(horsegpt_read.d(r.event_date)) own from barrel_db.results r where r.source_event_id = b.ref) o
  -- a list's days can be typed wrong: a year off, or months apart
  cross join lateral (select d.last_day - d.first_day <= days and (o.own is null or (d.first_day <= o.own + days and d.last_day >= o.own - days)) fits from (select (s->>'list_show_days')::int days) x) k
  where b.runs >= (s->>'list_show_runs')::int and b.runs * 100 >= a.runs * (s->>'list_show_pct')::int
    and coalesce(b.next_runs, 0) * 2 <= b.runs  -- the same runs listed under two arenas say nothing
  on conflict (event_ref) do nothing;
  get diagnostics n = row_count; return n;
end $f$;

create function horsegpt_read.read_event_facts() returns integer language plpgsql security definer set search_path to '' as $f$
declare n integer; t integer := horsegpt_read.read_list_shows();
begin
  drop table if exists pg_temp.said;
  -- the first list that says something wins: a site's own page, then the lists we were given
  create temp table said on commit drop as
  select x.rank, x.list, x.platform, x.ref, nullif(btrim(x.name), '') name, x.first_day, coalesce(x.last_day, x.first_day) last_day, nullif(btrim(x.city), '') city,
    nullif(btrim(x.state), '') state, nullif(btrim(x.venue), '') venue, nullif(btrim(x.address), '') address, nullif(btrim(x.producer), '') producer, x.details, x.url
  from (
    select 1 rank, 'raw.bbr_shows' list, 'BBR' platform, event_id ref, name, start_date first_day, end_date last_day, city, state, venue, address, producer,
      horsegpt_read.pair('Added money', added_money) || horsegpt_read.pair('About this show', event_info) || horsegpt_read.pair('Contact', producer_person)
        || horsegpt_read.pair('Phone', phone) || horsegpt_read.pair('Website', website) details, source_url url from raw.bbr_shows
    union all (select distinct on (v.platform, v.event_id) 2, 'raw.events', v.platform, v.event_id, v.name, horsegpt_read.d(v.start_date), horsegpt_read.d(v.end_date),
      v.city, v.state, v.venue, v.venue_address, v.producer_name, '[]'::jsonb, null from raw.events v order by v.platform, v.event_id, v.scraped_at desc nulls last)
    union all select 3, 'raw.sgp_brasil_events', platform, event_id, name, horsegpt_read.d(start_date), horsegpt_read.d(end_date), city, state, venue, venue_address, producer_name, '[]', source_url from raw.sgp_brasil_events
    union all select 3, 'raw.split_timing_events', platform, event_id, name, horsegpt_read.d(start_date), horsegpt_read.d(end_date), city, state, venue, null, producer_name, '[]', source_url from raw.split_timing_events
    union all select 3, 'raw.bpitaly_events', platform, 'bpit-' || event_id, name, horsegpt_read.d(start_date), horsegpt_read.d(end_date), city, state, nullif(venue, city), venue_address, producer_name, '[]', source_url from raw.bpitaly_events
    union all select 3, 'raw.au_events', platform, event_id, name, horsegpt_read.d(start_date), horsegpt_read.d(end_date), city, state,
      horsegpt_read.place_of(venue), venue_address, producer_name, '[]', source_url from raw.au_events
    union all select 3, 'raw.arena_saddl_events', case platform when '377_arena' then 'google_sheets' else platform end, event_id, name, horsegpt_read.d(start_date), horsegpt_read.d(end_date),
      city, state, venue, venue_address, producer_name, '[]', source_url from raw.arena_saddl_events
    union all select 4, 'barrel_db.event_details', source, source_event_id, event_name, horsegpt_read.d(start_date), horsegpt_read.d(end_date), city, state, horsegpt_read.place_of(venue),
      case when venue ~ '\d' then venue end, producer, horsegpt_read.pair('Entry fee', entry_fee) || horsegpt_read.pair('Added money', added_money) || horsegpt_read.pair('Website', producer_website), source_url from barrel_db.event_details
    union all select 5, 'barrel_db.event_addresses', 'SaddleBook', source_event_id, null, null, null, city, state, case when venue ~ '\d' then horsegpt_read.place_of(venue) end,
      coalesce(street_address, case when venue ~ '\d' then venue end), producer, '[]', null from barrel_db.event_addresses where source_event_id like 'sb-%'
    union all select 6, 'eBarrelRacing yearly lists', 'eBarrelRacing', event_ref, null, first_day, last_day, null, null, arena, null, producer,
      horsegpt_read.pair('Run days in the yearly list', to_char(first_day, 'FMMonth FMDD, YYYY') || case when last_day > first_day then ' to ' || to_char(last_day, 'FMMonth FMDD, YYYY') else '' end), null from horsegpt_read.list_shows) x
  where x.ref is not null and x.platform is not null;
  delete from horsegpt_read.event_facts f where not exists (select 1 from pg_temp.said s where s.platform = f.platform and s.ref = f.event_ref);
  insert into horsegpt_read.event_facts as f (platform, event_ref, name, start_date, end_date, city, state, venue, address, producer, details, source_url, lists)
  select platform, ref, (array_agg(name order by rank) filter (where name is not null))[1], (array_agg(first_day order by rank) filter (where first_day is not null))[1],
    (array_agg(last_day order by rank) filter (where last_day is not null))[1], (array_agg(city order by rank) filter (where city is not null))[1],
    (array_agg(state order by rank) filter (where state is not null))[1], (array_agg(venue order by rank) filter (where venue is not null))[1],
    (array_agg(address order by rank) filter (where address is not null))[1], (array_agg(producer order by rank) filter (where producer is not null))[1],
    coalesce((array_agg(details order by rank) filter (where details <> '[]'))[1], '[]'), (array_agg(url order by rank) filter (where url is not null))[1], array_agg(list order by rank, list)
  from pg_temp.said group by 1, 2
  on conflict (platform, event_ref) do update set name = excluded.name, start_date = excluded.start_date, end_date = excluded.end_date, city = excluded.city, state = excluded.state,
    venue = excluded.venue, address = excluded.address, producer = excluded.producer, details = excluded.details, source_url = excluded.source_url, lists = excluded.lists, read_at = now()
  where (f.name, f.start_date, f.end_date, f.city, f.state, f.venue, f.address, f.producer, f.details, f.source_url, f.lists) is distinct from
    (excluded.name, excluded.start_date, excluded.end_date, excluded.city, excluded.state, excluded.venue, excluded.address, excluded.producer, excluded.details, excluded.source_url, excluded.lists);
  get diagnostics n = row_count; return t + n;
end $f$;
revoke all on function horsegpt_read.us_day(text), horsegpt_read.place_of(text), horsegpt_read.pair(text, text), horsegpt_read.read_list_shows(),
  horsegpt_read.read_event_facts() from public, anon, authenticated;

-- every event list, where names_events() read one; a show keeps the name its results carry when no list has one
select records.edit_fn('horsegpt_read.names_events()', array[
  ['t := horsegpt_read.names_wpra();', 't := horsegpt_read.names_wpra() + horsegpt_read.read_event_facts();'],
  ['select distinct on (v.platform, v.event_id) v.platform, v.event_id, v.name, horsegpt_read.d(v.start_date) start_date, v.city, v.state, v.venue,', 'select v.platform, v.event_ref event_id, v.name, v.start_date, v.city, v.state, v.venue,'],
  ['v.producer_name producer, null::text source_url, null::text wpra_id', 'v.producer, v.source_url, null::text wpra_id'],
  ['from raw.events v order by v.platform, v.event_id, v.scraped_at desc nulls last) x', 'from horsegpt_read.event_facts v) x'],
  ['nullif(btrim(x.name), '''')', 'coalesce(nullif(btrim(x.name), ''''), b.name)'],
  ['where (e.name, e.venue, e.producer, e.results, e.city, e.state) is distinct from', 'where (e.name, e.start_date, e.venue, e.producer, e.results, e.city, e.state, e.source_url) is distinct from'],
  ['(excluded.name, excluded.venue, excluded.producer, excluded.results, excluded.city, excluded.state);', '(excluded.name, excluded.start_date, excluded.venue, excluded.producer, excluded.results, excluded.city, excluded.state, excluded.source_url);']], '24');
select records.edit_fn('public.horsegpt_event_details(text,text,text)', array[
  ['v.venue, x.address, x.end_date,', 'v.venue, coalesce(x.address, f.address), coalesce(x.end_date, f.end_date),'],
  ['coalesce(x.details, ''[]'')', 'coalesce(x.details, f.details, ''[]'')'],
  ['coalesce(x.source_url, v.source_url), x.pulled_at', 'coalesce(x.source_url, v.source_url), coalesce(x.pulled_at, case when ''raw.bbr_shows'' = any (f.lists) then f.read_at end)'],
  ['on x.wpra_id = v.wpra_id where', 'on x.wpra_id = v.wpra_id left join horsegpt_read.event_facts f on f.event_ref = v.event_ref and f.platform = v.platform and not v.made where']], '24');
select horsegpt_read.names_events();

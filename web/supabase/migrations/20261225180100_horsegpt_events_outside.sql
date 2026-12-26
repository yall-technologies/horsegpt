-- Events from outside sources in the same list as events posted here, so following, saving, planning and claiming work for them too.
-- Every one names its source. A name that reads like a made-up event stays hidden until it is fixed. Listings of the same event become one.
-- Undo: supabase/undo/UNDO_20261225180100_horsegpt_events_outside.sql

create table if not exists horsegpt.event_sources (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 2 and 80),
  site text check (site ~ '^https://[^ ]+$'),
  is_on boolean not null default true,
  started_at timestamptz,
  finished_at timestamptz,
  last_seen integer not null default 0,
  last_new integer not null default 0,
  last_problem text check (char_length(last_problem) <= 300),
  created_at timestamptz not null default now()
);
alter table horsegpt.event_sources enable row level security;
alter table horsegpt.event_sources force row level security;
create policy event_sources_staff on horsegpt.event_sources for select to authenticated using ((select horsegpt.is_admin()));
comment on table horsegpt.event_sources is 'Places we read event listings from, whether each is on, and how the last read went.';
revoke all on horsegpt.event_sources from public, anon, authenticated;
grant select on horsegpt.event_sources to authenticated;
grant select, insert, update, delete on horsegpt.event_sources to service_role;
insert into horsegpt.event_sources (key, name, site) values ('wpra', 'WPRA', 'https://wpra.com') on conflict (key) do nothing;

create table if not exists horsegpt.event_venues (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 110),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  name_key text not null,
  city text check (char_length(city) <= 80),
  state text not null check (state ~ '^[A-Z]{2}$'),
  address text check (char_length(address) <= 200),
  lat numeric check (lat between -90 and 90),
  lng numeric check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  unique (name_key, state)
);
alter table horsegpt.event_venues enable row level security;
alter table horsegpt.event_venues force row level security;
create policy event_venues_members on horsegpt.event_venues for select to authenticated using ((select horsegpt.is_member()));
comment on table horsegpt.event_venues is 'One row for each arena events are held at, made from the events themselves.';
revoke all on horsegpt.event_venues from public, anon, authenticated;
grant select on horsegpt.event_venues to authenticated;
grant select, insert, update, delete on horsegpt.event_venues to service_role;

alter table horsegpt.events
  add column if not exists source_key text references horsegpt.event_sources (key) on update cascade on delete set null,
  add column if not exists source_ref text check (char_length(source_ref) <= 120),
  add column if not exists source_url text check (source_url ~ '^https://[^ ]+$'),
  add column if not exists source_seen_at timestamptz,
  add column if not exists producer_name text check (char_length(producer_name) <= 160),
  add column if not exists address text check (char_length(address) <= 200),
  add column if not exists enter_how text check (char_length(enter_how) <= 300),
  add column if not exists facts jsonb not null default '[]'::jsonb check (jsonb_typeof(facts) = 'array'),
  add column if not exists is_test boolean not null default false,
  add column if not exists same_as uuid references horsegpt.events (id) on delete set null,
  add column if not exists corrected boolean not null default false,
  add column if not exists place_looked_at timestamptz,
  add column if not exists cover text check (char_length(cover) <= 40),
  add column if not exists ground text check (char_length(ground) <= 60),
  add column if not exists venue_id uuid references horsegpt.event_venues (id) on delete set null;
grant insert (address, enter_how, cover, ground), update (address, enter_how, cover, ground) on horsegpt.events to authenticated;
create unique index if not exists events_outside_ref_idx on horsegpt.events (source_key, source_ref) where source_ref is not null;
create index if not exists events_dates_idx on horsegpt.events (starts_on, id) where hidden_at is null and status <> 'draft';
create index if not exists events_venue_idx on horsegpt.events (venue_id, starts_on) where venue_id is not null;
create index if not exists events_same_as_idx on horsegpt.events (same_as) where same_as is not null;

-- One spelling for comparing names: lower case, letters and numbers, no year.
create or replace function horsegpt.event_name_key(p_name text)
returns text language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(lower(coalesce(p_name, '')), '(^|[^0-9])(19|20)[0-9]{2}([^0-9]|$)', ' ', 'g'), '[^a-z0-9]+', ' ', 'g'));
$$;

create or replace function horsegpt.event_name_blocked(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from regexp_split_to_table(coalesce(horsegpt.setting('event_blocked_words') #>> '{}', ''), ';') w
    where btrim(w) <> '' and position(' ' || horsegpt.event_name_key(w) || ' ' in ' ' || horsegpt.event_name_key(p_name) || ' ') > 0);
$$;

-- The same rules as before, plus: a made-up name keeps the event hidden, and only a source read can say where an event came from.
create or replace function horsegpt.guard_events()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_intake boolean := coalesce(current_setting('horsegpt.event_intake', true), 'off') = 'on';
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' and not v_intake and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if not v_intake and (new.hidden_at is not null or new.hidden_by is not null or new.source_key is not null or new.source_ref is not null
       or new.is_test or new.corrected or new.same_as is not null or new.facts <> '[]'::jsonb) then
      raise exception 'That field cannot be set' using errcode = '42501';
    end if;
    if not v_intake and not horsegpt.is_admin() and (select count(*) from horsegpt.events e
        where e.owner_id = new.owner_id and e.created_at > now() - interval '1 day') >= horsegpt.setting_int('new_events_per_day', 20) then
      raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('new_events_per_day', 20) using errcode = '54000';
    end if;
  else
    if new.owner_id is distinct from old.owner_id
       and not (new.owner_id is null and not exists (select 1 from auth.users u where u.id = old.owner_id)) then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if old.status = 'draft' and new.status <> 'draft' and not v_intake and not horsegpt.is_producer() then
      raise exception 'HG_NOT_PRODUCER: apply to be a producer before publishing events' using errcode = '42501';
    end if;
    if (new.hidden_at is distinct from old.hidden_at or new.hidden_by is distinct from old.hidden_by)
       and coalesce(current_setting('horsegpt.allow_hide', true), 'off') <> 'on' then
      raise exception 'Only an admin can hide or show this' using errcode = '42501';
    end if;
    if not v_intake and (new.source_key, new.source_ref, new.source_url, new.is_test, new.corrected, new.same_as, new.facts)
       is distinct from (old.source_key, old.source_ref, old.source_url, old.is_test, old.corrected, old.same_as, old.facts)
       and not (new.source_key is null and not exists (select 1 from horsegpt.event_sources s where s.key = old.source_key)
                or new.same_as is null and not exists (select 1 from horsegpt.events s where s.id = old.same_as)) then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
  end if;
  if tg_op = 'INSERT' or new.name is distinct from old.name or (old.status = 'draft') <> (new.status = 'draft') then
    if new.status <> 'draft' and not horsegpt.is_admin() and horsegpt.event_name_blocked(new.name) then
      new.is_test := true;
      new.hidden_at := coalesce(new.hidden_at, now());
    elsif new.is_test and not horsegpt.event_name_blocked(new.name) then
      new.is_test := false;
      if new.hidden_by is null and new.same_as is null then new.hidden_at := null; end if;
    end if;
  end if;
  return new;
end $$;

-- Every event with an arena and a state gets its arena's page. Same arena, same row, whoever posts the event.
create or replace function horsegpt.event_link_venue()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_key text := horsegpt.event_name_key(new.venue);
begin
  if new.status = 'draft' or new.is_test or new.state is null or char_length(v_key) < 3 then new.venue_id := null; return new; end if;
  insert into horsegpt.event_venues as v (slug, name, name_key, city, state, address, lat, lng)
  values (btrim(left(replace(v_key, ' ', '-'), 90), '-') || '-' || lower(new.state) || '-' || left(md5(v_key || new.state), 6),
          btrim(new.venue), v_key, new.city, new.state, new.address, new.lat, new.lng)
  on conflict (name_key, state) do update set address = coalesce(v.address, excluded.address), city = coalesce(v.city, excluded.city),
    lat = coalesce(v.lat, excluded.lat), lng = case when v.lat is null then excluded.lng else v.lng end
  returning v.id into new.venue_id;
  return new;
end $$;
create trigger events_venue before insert or update of venue, state, city, address, lat, lng, status, name, is_test on horsegpt.events
  for each row execute function horsegpt.event_link_venue();

-- After staff change the list of made-up words: every event is looked at again.
create or replace function horsegpt.event_names_recheck()
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if (select auth.uid()) is not null and not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  perform set_config('horsegpt.event_intake', 'on', true);
  perform set_config('horsegpt.allow_hide', 'on', true);
  update horsegpt.events e set is_test = b.bad, hidden_at = case when b.bad then coalesce(e.hidden_at, now()) when e.hidden_by is null and e.same_as is null then null else e.hidden_at end
    from (select x.id, horsegpt.event_name_blocked(x.name) bad from horsegpt.events x where x.status <> 'draft') b
   where b.id = e.id and b.bad <> e.is_test;
  get diagnostics n = row_count;
  perform set_config('horsegpt.event_intake', 'off', true);
  perform set_config('horsegpt.allow_hide', 'off', true);
  return n;
end $$;

-- True once for each source when it is due, so two visits never read it twice.
create or replace function horsegpt.event_source_due(p_key text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.event_sources s set started_at = now()
   where s.key = p_key and s.is_on and horsegpt.flag_on('events_outside_pull')
     and (s.started_at is null or s.started_at < now() - make_interval(hours => horsegpt.setting_int('events_pull_hours')));
  return found;
end $$;

create or replace function horsegpt.event_source_done(p_key text, p_seen integer, p_new integer, p_problem text)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.event_sources s set finished_at = now(), last_seen = coalesce(p_seen, 0), last_new = coalesce(p_new, 0), last_problem = left(nullif(btrim(coalesce(p_problem, '')), ''), 300)
   where s.key = p_key;
$$;

-- Takes a source's listings in. Once somebody runs the event here, only what the source says is refreshed; their own words stay.
create or replace function horsegpt.events_take_in(p_key text, p_rows jsonb)
returns table (seen integer, added integer) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare r record; v_seen integer := 0; v_added integer := 0; v_id uuid;
begin
  perform set_config('horsegpt.event_intake', 'on', true);
  for r in select x.ref, regexp_replace(btrim(x.name), '\s+', ' ', 'g') name, x.starts_on, case when x.ends_on >= x.starts_on then x.ends_on end ends_on,
                  case when x.kind in ('show', 'rodeo', 'race', 'jackpot', 'futurity', 'clinic', 'sale', 'series') then x.kind else 'other' end kind,
                  left(nullif(btrim(x.venue), ''), 160) venue, left(nullif(btrim(x.address), ''), 200) address, left(nullif(btrim(x.city), ''), 80) city,
                  case when upper(btrim(x.state)) ~ '^[A-Z]{2}$' then upper(btrim(x.state)) end state, case when x.url ~ '^https://[^ ]+$' then x.url end url,
                  left(nullif(btrim(x.producer), ''), 160) producer, left(nullif(btrim(x.enter_how), ''), 300) enter_how, left(nullif(btrim(x.contact), ''), 300) contact,
                  coalesce(x.disciplines[1:12], '{}') disciplines, greatest(0, coalesce(x.added_money_cents, 0)) added_money_cents,
                  case when jsonb_typeof(x.facts) = 'array' then x.facts else '[]'::jsonb end facts, case when x.cancelled then 'cancelled' else 'published' end status
             from jsonb_to_recordset(p_rows) x(ref text, name text, kind text, starts_on date, ends_on date, venue text, address text, city text, state text,
               url text, producer text, enter_how text, contact text, disciplines text[], added_money_cents bigint, facts jsonb, cancelled boolean)
            where char_length(x.ref) between 1 and 120 and x.starts_on is not null and char_length(btrim(coalesce(x.name, ''))) between 2 and 160
            limit horsegpt.setting_int('events_pull_max') loop
    v_seen := v_seen + 1;
    select e.id into v_id from horsegpt.events e where e.source_key = p_key and e.source_ref = r.ref;
    if v_id is null then
      insert into horsegpt.events (owner_id, name, slug, kind, disciplines, starts_on, ends_on, venue, address, city, state, status, added_money_cents,
          contact, source_key, source_ref, source_url, source_seen_at, producer_name, enter_how, facts)
      values (null, r.name, btrim(left(coalesce(nullif(btrim(regexp_replace(lower(r.name), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'event'), 60), '-') || '-' || left(md5(p_key || r.ref), 8),
          r.kind, r.disciplines, r.starts_on, r.ends_on, r.venue, r.address, r.city, r.state, r.status, r.added_money_cents,
          r.contact, p_key, r.ref, r.url, now(), r.producer, r.enter_how, r.facts);
      v_added := v_added + 1;
      continue;
    end if;
    update horsegpt.events e set source_url = r.url, source_seen_at = now(), facts = r.facts where e.id = v_id;
    -- still nobody's: the source's own words win, except what members corrected together
    update horsegpt.events e set name = r.name, kind = r.kind, disciplines = r.disciplines, starts_on = r.starts_on, ends_on = r.ends_on, venue = r.venue, address = r.address,
        city = r.city, state = r.state, status = r.status, added_money_cents = r.added_money_cents, contact = r.contact, producer_name = r.producer, enter_how = r.enter_how,
        lat = case when (e.city, e.state) is distinct from (r.city, r.state) then null else e.lat end,
        lng = case when (e.city, e.state) is distinct from (r.city, r.state) then null else e.lng end,
        place_looked_at = case when (e.city, e.state) is distinct from (r.city, r.state) then null else e.place_looked_at end
     where e.id = v_id and e.owner_id is null and not e.corrected and not exists (select 1 from horsegpt.event_staff st where st.event_id = e.id)
       and (e.name, e.kind, e.disciplines, e.starts_on, e.ends_on, e.venue, e.address, e.city, e.state, e.status, e.added_money_cents, e.contact, e.producer_name, e.enter_how)
           is distinct from (r.name, r.kind, r.disciplines, r.starts_on, r.ends_on, r.venue, r.address, r.city, r.state, r.status, r.added_money_cents, r.contact, r.producer, r.enter_how);
  end loop;
  perform set_config('horsegpt.event_intake', 'off', true);
  return query select v_seen, v_added;
end $$;

-- Towns of coming events with no spot on the map yet, the soonest first. A town already known here is filled in without asking anyone.
create or replace function horsegpt.event_places_wanted(p_limit integer)
returns table (city text, state text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform set_config('horsegpt.event_intake', 'on', true);
  update horsegpt.events e set lat = k.lat, lng = k.lng, place_looked_at = now()
    from (select distinct on (lower(x.city), x.state) lower(x.city) city, x.state, x.lat, x.lng from horsegpt.events x
           where x.lat is not null and x.lng is not null and x.city is not null and x.state is not null order by lower(x.city), x.state, x.updated_at desc) k
   where e.lat is null and lower(e.city) = k.city and e.state = k.state and e.status <> 'draft';
  perform set_config('horsegpt.event_intake', 'off', true);
  return query select min(e.city), e.state from horsegpt.events e
    where e.lat is null and e.place_looked_at is null and e.city is not null and e.state is not null and e.status <> 'draft' and e.hidden_at is null
      and coalesce(e.ends_on, e.starts_on) >= current_date
    group by lower(e.city), e.state order by min(e.starts_on) limit greatest(0, least(p_limit, 100));
end $$;

-- No spot found: remembered, so the same town isn't asked for again.
create or replace function horsegpt.event_place_found(p_city text, p_state text, p_lat numeric, p_lng numeric)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform set_config('horsegpt.event_intake', 'on', true);
  update horsegpt.events e set lat = p_lat, lng = p_lng, place_looked_at = now()
   where e.lat is null and lower(e.city) = lower(p_city) and e.state = p_state and e.status <> 'draft';
  get diagnostics n = row_count;
  perform set_config('horsegpt.event_intake', 'off', true);
  return n;
end $$;

-- Straight line in miles between two spots.
create or replace function horsegpt.event_miles(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric)
returns numeric language sql immutable parallel safe set search_path = '' as $$
  select round((3959 * 2 * asin(least(1, sqrt(power(sin(radians((b_lat - a_lat)::float8) / 2), 2)
    + cos(radians(a_lat::float8)) * cos(radians(b_lat::float8)) * power(sin(radians((b_lng - a_lng)::float8) / 2), 2)))))::numeric, 1);
$$;

-- The finder. One list for events posted here and events from sources, with every filter in one place.
-- p: q, from, to, states[], kinds[], disciplines[], lat, lng, miles, added (dollars), open (entries open now), who ('saved', 'mine', 'here', 'outside'),
-- venue (id), producer, sort ('date', 'near', 'money', 'closing', 'new'), limit, skip.
-- Is it one of an association's events? Its classes ask for the membership, it is sanctioned by it, or its source is that association.
create or replace function horsegpt.event_of_group(p_event uuid, p_group text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_sanctions s where s.event_id = p_event and s.status in ('submitted', 'approved') and position(' ' || p_group || ' ' in ' ' || horsegpt.event_name_key(s.association) || ' ') > 0)
      or exists (select 1 from horsegpt.classes c where c.event_id = p_event and c.revoked_at is null and position(' ' || p_group || ' ' in ' ' || horsegpt.event_name_key(to_jsonb(c) ->> 'needs_membership') || ' ') > 0)
      or exists (select 1 from horsegpt.events e join horsegpt.event_sources s on s.key = e.source_key where e.id = p_event and horsegpt.event_name_key(s.name) = p_group);
$$;

create or replace function horsegpt.events_find(p jsonb default '{}'::jsonb)
returns table (id uuid, slug text, name text, kind text, disciplines text[], starts_on date, ends_on date, venue text, city text, state text, lat numeric, lng numeric,
  entries_open_at timestamptz, entries_close_at timestamptz, status text, status_tag text, miles numeric, added_money_cents bigint, producer_name text,
  source_name text, enter_how text, saved boolean, entered boolean, classes integer, total integer)
language sql stable security definer set search_path = '' as $$
  with me as materialized (select (select auth.uid()) uid, horsegpt.is_member() ok, horsegpt.flag_on('events_outside_on') outside),
  want as materialized (select
      nullif(horsegpt.event_name_key(left(p ->> 'q', 80)), '') q, nullif(p ->> 'from', '')::date d1, nullif(p ->> 'to', '')::date d2,
      nullif(array(select upper(x) from jsonb_array_elements_text(coalesce(p -> 'states', '[]')) x), '{}') states,
      nullif(array(select x from jsonb_array_elements_text(coalesce(p -> 'kinds', '[]')) x), '{}') kinds,
      nullif(array(select lower(x) from jsonb_array_elements_text(coalesce(p -> 'disciplines', '[]')) x), '{}') disciplines,
      (p ->> 'lat')::numeric lat, (p ->> 'lng')::numeric lng, (p ->> 'miles')::numeric miles, coalesce((p ->> 'added')::bigint, 0) * 100 added,
      coalesce((p ->> 'open')::boolean, false) only_open, p ->> 'who' who, nullif(p ->> 'venue', '')::uuid venue, lower(nullif(p ->> 'cover', '')) cover, lower(nullif(p ->> 'ground', '')) ground, nullif(horsegpt.event_name_key(p ->> 'group'), '') member_of, nullif(horsegpt.event_name_key(p ->> 'producer'), '') producer,
      coalesce(p ->> 'sort', 'date') sort, greatest(1, least(coalesce((p ->> 'limit')::int, horsegpt.setting_int('events_shown')), 1000)) lim, greatest(0, coalesce((p ->> 'skip')::int, 0)) skip),
  hits as (
    select e.*, s.name source_name, coalesce(e.producer_name, pr.name) made_by, me.uid,
           case when w.lat is not null and w.lng is not null and e.lat is not null and e.lng is not null then horsegpt.event_miles(w.lat, w.lng, e.lat, e.lng) end miles
      from horsegpt.events e cross join me cross join want w
      left join horsegpt.event_sources s on s.key = e.source_key
      left join horsegpt.profiles pr on pr.id = e.producer_profile_id
     where me.ok and e.status <> 'draft' and e.hidden_at is null
       and (e.source_key is null or (me.outside and s.is_on))
       and (e.owner_id is null or not horsegpt.blocked_by_me(e.owner_id))
       and (w.d1 is null or coalesce(e.ends_on, e.starts_on) >= w.d1) and (w.d2 is null or e.starts_on <= w.d2)
       and (w.states is null or e.state = any (w.states)) and (w.kinds is null or e.kind = any (w.kinds))
       and (w.disciplines is null or exists (select 1 from unnest(e.disciplines) d where lower(d) = any (w.disciplines))
            or exists (select 1 from horsegpt.classes c where c.event_id = e.id and lower(c.discipline) = any (w.disciplines)))
       and e.added_money_cents >= w.added and (w.venue is null or e.venue_id = w.venue)
       and (w.cover is null or lower(e.cover) = w.cover) and (w.ground is null or lower(e.ground) = w.ground) and (w.member_of is null or horsegpt.event_of_group(e.id, w.member_of))
       and (w.producer is null or horsegpt.event_name_key(coalesce(e.producer_name, pr.name)) = w.producer)
       and (w.q is null or position(w.q in horsegpt.event_name_key(e.name || ' ' || coalesce(e.venue, '') || ' ' || coalesce(e.city, '') || ' ' || coalesce(e.producer_name, pr.name, ''))) > 0)
       and (w.who is distinct from 'outside' or e.source_key is not null) and (w.who is distinct from 'here' or e.source_key is null)
       and (w.who is distinct from 'saved' or exists (select 1 from horsegpt.event_saves v where v.event_id = e.id and v.user_id = me.uid))
       and (w.who is distinct from 'mine' or exists (select 1 from horsegpt.entries n where n.event_id = e.id and n.entrant_id = me.uid and n.status not in ('scratched', 'cancelled'))
            or exists (select 1 from horsegpt.event_rsvps g where g.event_id = e.id and g.user_id = me.uid and g.status <> 'not_going'))
       and (not w.only_open or (e.status in ('published', 'live') and (e.entries_open_at is null or e.entries_open_at <= now()) and (e.entries_close_at is null or e.entries_close_at > now())
            and exists (select 1 from horsegpt.classes c where c.event_id = e.id and c.status = 'open')))),
  near as (select h.* from hits h cross join want w where w.miles is null or w.lat is null or h.miles <= w.miles)
  select n.id, n.slug, n.name, n.kind, n.disciplines, n.starts_on, n.ends_on, n.venue, n.city, n.state, n.lat, n.lng, n.entries_open_at, n.entries_close_at, n.status,
         case when n.status = 'cancelled' then 'cancelled' when n.status = 'live' then 'live_now' when n.status in ('final', 'results_in') then n.status
              when n.entries_close_at > now() and n.entries_close_at <= now() + make_interval(hours => horsegpt.setting_int('events_closing_soon_hours'))
                then 'closes_in_' || ceil(extract(epoch from (n.entries_close_at - now())) / 86400)::int || 'd'
              when coalesce(n.ends_on, n.starts_on) >= current_date then 'upcoming' else 'past' end,
         n.miles, n.added_money_cents, n.made_by, n.source_name, n.enter_how,
         exists (select 1 from horsegpt.event_saves v where v.event_id = n.id and v.user_id = n.uid),
         exists (select 1 from horsegpt.entries x where x.event_id = n.id and x.entrant_id = n.uid and x.status not in ('scratched', 'cancelled')),
         (select count(*)::int from horsegpt.classes c where c.event_id = n.id and c.revoked_at is null),
         (count(*) over ())::int
    from near n cross join want w
   order by case when w.sort = 'near' then n.miles end nulls last, case when w.sort = 'money' then -n.added_money_cents end,
            case when w.sort = 'closing' then n.entries_close_at end nulls last, case when w.sort = 'new' then n.created_at end desc nulls last, n.starts_on, n.name, n.id
   limit (select lim from want) offset (select skip from want);
$$;

-- Other listings that look like the same event: close dates, same state, much the same name.
create or replace function horsegpt.event_copies(p_name text, p_starts date, p_state text, p_not uuid default null)
returns table (id uuid, slug text, name text, starts_on date, venue text, city text, state text, source_name text, alike integer)
language sql stable security definer set search_path = '' as $$
  select x.id, x.slug, x.name, x.starts_on, x.venue, x.city, x.state, x.source_name, x.alike from (
    select e.id, e.slug, e.name, e.starts_on, e.venue, e.city, e.state, s.name source_name,
           (100 * extensions.similarity(horsegpt.event_name_key(e.name), horsegpt.event_name_key(p_name)))::int alike
      from horsegpt.events e left join horsegpt.event_sources s on s.key = e.source_key
     where horsegpt.is_member() and e.status <> 'draft' and e.hidden_at is null and e.id is distinct from p_not and e.state = upper(p_state)
       and e.starts_on between p_starts - horsegpt.setting_int('event_copy_days') and p_starts + horsegpt.setting_int('event_copy_days')) x
   where x.alike >= horsegpt.setting_int('event_copy_match') order by x.alike desc, x.starts_on limit 5;
$$;

-- Staff only: pairs in the list that look like one event, then one tap to make them one. The kept event takes the other's followers.
create or replace function horsegpt.admin_event_copies(p_limit integer default 50)
returns table (a_id uuid, a_slug text, a_name text, b_id uuid, b_slug text, b_name text, starts_on date, state text, alike integer)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  return query
    select a.id, a.slug, a.name, b.id, b.slug, b.name, a.starts_on, a.state,
           (100 * extensions.similarity(horsegpt.event_name_key(a.name), horsegpt.event_name_key(b.name)))::int k
      from horsegpt.events a join horsegpt.events b on b.state = a.state and b.id > a.id
       and b.starts_on between a.starts_on - horsegpt.setting_int('event_copy_days') and a.starts_on + horsegpt.setting_int('event_copy_days')
     where a.hidden_at is null and b.hidden_at is null and a.status <> 'draft' and b.status <> 'draft' and coalesce(a.ends_on, a.starts_on) >= current_date
       and 100 * extensions.similarity(horsegpt.event_name_key(a.name), horsegpt.event_name_key(b.name)) >= horsegpt.setting_int('event_copy_match')
       and not exists (select 1 from horsegpt.event_not_same d where d.a = a.id and d.b = b.id)
     order by k desc, a.starts_on limit greatest(1, least(p_limit, 200));
end $$;

create table if not exists horsegpt.event_not_same (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references horsegpt.events (id) on delete cascade,
  b uuid not null references horsegpt.events (id) on delete cascade,
  decided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (a, b), check (a < b)
);
alter table horsegpt.event_not_same enable row level security;
alter table horsegpt.event_not_same force row level security;
create policy event_not_same_staff on horsegpt.event_not_same for select to authenticated using ((select horsegpt.is_admin()));
comment on table horsegpt.event_not_same is 'Two events staff looked at and said are not the same one.';
revoke all on horsegpt.event_not_same from public, anon, authenticated;
grant select on horsegpt.event_not_same to authenticated;
grant select, insert, update, delete on horsegpt.event_not_same to service_role;

create or replace function horsegpt.admin_event_same(p_keep uuid, p_drop uuid, p_same boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  if p_keep = p_drop or not exists (select 1 from horsegpt.events where id = p_keep and same_as is null) or not exists (select 1 from horsegpt.events where id = p_drop) then
    raise exception 'HG_NOT_FOUND: pick two events' using errcode = '22023';
  end if;
  if not p_same then
    insert into horsegpt.event_not_same (a, b, decided_by) values (least(p_keep, p_drop), greatest(p_keep, p_drop), (select auth.uid())) on conflict (a, b) do nothing;
  else
    if exists (select 1 from horsegpt.entries n where n.event_id = p_drop) then
      raise exception 'HG_HAS_ENTRIES: keep the one people entered' using errcode = '22023';
    end if;
    insert into horsegpt.event_saves (event_id, user_id) select p_keep, v.user_id from horsegpt.event_saves v where v.event_id = p_drop on conflict do nothing;
    insert into horsegpt.event_rsvps (event_id, user_id, status, guests) select p_keep, g.user_id, g.status, g.guests from horsegpt.event_rsvps g where g.event_id = p_drop on conflict do nothing;
    insert into horsegpt.watches (owner_id, target_kind, event_id, alert_kinds, channel) select w.owner_id, 'event', p_keep, w.alert_kinds, w.channel from horsegpt.watches w
      where w.event_id = p_drop and not exists (select 1 from horsegpt.watches k where k.event_id = p_keep and k.owner_id = w.owner_id);
    perform set_config('horsegpt.event_intake', 'on', true);
    perform set_config('horsegpt.allow_hide', 'on', true);
    update horsegpt.events set same_as = p_keep, hidden_at = coalesce(hidden_at, now()) where id = p_drop;
    perform set_config('horsegpt.event_intake', 'off', true);
    perform set_config('horsegpt.allow_hide', 'off', true);
  end if;
  perform horsegpt.audit_write('event_same_decide', 'event', p_drop::text, null, jsonb_build_object('keep', p_keep, 'same', p_same), null);
end $$;

-- Staff only: how each source is doing, and its switch.
create or replace function horsegpt.admin_event_source_set(p_key text, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Staff only' using errcode = '42501'; end if;
  update horsegpt.event_sources set is_on = p_on where key = p_key;
  if not found then raise exception 'HG_NOT_FOUND: no such source' using errcode = '22023'; end if;
  perform horsegpt.audit_write('event_source_set', 'event_source', p_key, null, jsonb_build_object('on', p_on), null);
end $$;

-- Where an old link to a doubled event should go.
create or replace function horsegpt.event_moved_to(p_slug text)
returns text language sql stable security definer set search_path = '' as $$
  select k.slug from horsegpt.events e join horsegpt.events k on k.id = e.same_as where e.slug = p_slug and k.hidden_at is null and k.status <> 'draft' and horsegpt.is_member();
$$;

revoke all on function horsegpt.event_name_key(text), horsegpt.event_name_blocked(text), horsegpt.event_link_venue(), horsegpt.event_names_recheck(), horsegpt.event_source_due(text),
  horsegpt.event_source_done(text, integer, integer, text), horsegpt.events_take_in(text, jsonb), horsegpt.event_places_wanted(integer), horsegpt.event_place_found(text, text, numeric, numeric),
  horsegpt.event_miles(numeric, numeric, numeric, numeric), horsegpt.events_find(jsonb), horsegpt.event_of_group(uuid, text), horsegpt.event_copies(text, date, text, uuid), horsegpt.admin_event_copies(integer),
  horsegpt.admin_event_same(uuid, uuid, boolean), horsegpt.admin_event_source_set(text, boolean), horsegpt.event_moved_to(text) from public, anon, authenticated;
grant execute on function horsegpt.event_source_due(text), horsegpt.event_source_done(text, integer, integer, text), horsegpt.events_take_in(text, jsonb),
  horsegpt.event_places_wanted(integer), horsegpt.event_place_found(text, text, numeric, numeric) to service_role;
grant execute on function horsegpt.event_names_recheck(), horsegpt.events_find(jsonb), horsegpt.event_copies(text, date, text, uuid), horsegpt.admin_event_copies(integer),
  horsegpt.admin_event_same(uuid, uuid, boolean), horsegpt.admin_event_source_set(text, boolean), horsegpt.event_moved_to(text) to authenticated;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('event_sources', 'id', '{id}', 'document_artifact', 'event_source', null, 'name', null, 'belongs_to', true, true, 'A place event listings are read from, made a node when first looked up'),
  ('event_venues', 'id', '{id}', 'event_show', 'event_venue', null, 'name', null, 'belongs_to', true, true, 'An arena events are held at, made a node when first looked up'),
  ('event_not_same', 'id', '{id}', 'event_show', 'event_not_same', null, null, 'decided_by', 'belongs_to', true, true, 'Two events staff said are not the same, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger event_sources_node after delete on horsegpt.event_sources for each row execute function core.sync_node_trigger();
create trigger event_venues_node after delete on horsegpt.event_venues for each row execute function core.sync_node_trigger();
create trigger event_not_same_node after delete on horsegpt.event_not_same for each row execute function core.sync_node_trigger();

-- The events already here: made-up ones go out of members' sight, the rest get their arena's page.
select horsegpt.event_names_recheck();
update horsegpt.events set venue = venue where status <> 'draft' and venue is not null and state is not null and venue_id is null;

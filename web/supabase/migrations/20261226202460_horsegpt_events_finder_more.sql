-- What the second part changes in the first part's functions, so the first part's own files stay as they were checked: indoor or outdoor, ground and association
-- in the finder and in saved searches, a rider's limit counted by the rider's name, handing an entry over, and four more kinds of notice.
-- Additive. Undo: supabase/undo/UNDO_20261226202460_horsegpt_events_finder_more.sql
alter table horsegpt.events
  add column if not exists cover text check (char_length(cover) <= 40),
  add column if not exists ground text check (char_length(ground) <= 60);
grant insert (cover, ground), update (cover, ground) on horsegpt.events to authenticated;
-- Four more kinds of notice. The table's own list of kinds can't be widened without a drop, so each is kept under the nearest kind it has, with its own name in front of what it is about.
create or replace function horsegpt.event_tell(p_user uuid, p_kind text, p_about text, p_event uuid, p_title text, p_body text, p_link text)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.event_notices (user_id, event_id, kind, about) values (p_user, p_event, case when p_kind in ('draw', 'up_next') then 'last_call' when p_kind in ('place', 'series') then 'match' else p_kind end,
    case when p_kind in ('draw', 'up_next', 'place', 'series') then p_kind || ':' || p_about else p_about end) on conflict (user_id, kind, about) do nothing;
  if not found then return 0; end if;
  perform horsegpt.notify(p_user, 'reminders', 'event_' || p_kind, p_title, p_body, p_link, null, 'event', p_event);
  return 1;
end $$;


-- Is it one of an association's events? Its classes ask for the membership, it is sanctioned by it, or its source is that association.
create or replace function horsegpt.event_of_group(p_event uuid, p_group text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_sanctions s where s.event_id = p_event and s.status in ('submitted', 'approved') and position(' ' || p_group || ' ' in ' ' || horsegpt.event_name_key(s.association) || ' ') > 0)
      or exists (select 1 from horsegpt.classes c where c.event_id = p_event and c.revoked_at is null and position(' ' || p_group || ' ' in ' ' || horsegpt.event_name_key(c.needs_membership) || ' ') > 0)
      or exists (select 1 from horsegpt.events e join horsegpt.event_sources s on s.key = e.source_key where e.id = p_event and horsegpt.event_name_key(s.name) = p_group);
$$;
revoke all on function horsegpt.event_of_group(uuid, text) from public, anon, authenticated;

-- The finder, with three more filters: cover, ground and group.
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

create or replace function horsegpt.event_search_ok(p jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb; t text; n numeric;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return false; end if;
  for k, v in select x.key, x.value from jsonb_each(p) x loop
    t := jsonb_typeof(v);
    if k in ('states', 'kinds', 'disciplines') then
      if t <> 'array' then return false; end if;
      if jsonb_array_length(v) > 200 or exists (select 1 from jsonb_array_elements(v) x where jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') > 80) then return false; end if;
    elsif k in ('q', 'who', 'sort', 'cover', 'ground', 'group') then
      if t <> 'string' or char_length(v #>> '{}') > 80 then return false; end if;
    elsif k in ('from', 'to') then
      if t <> 'string' or (v #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
      perform (v #>> '{}')::date;
    elsif k in ('lat', 'lng', 'miles', 'added') then
      if t <> 'number' then return false; end if;
      n := (v #>> '{}')::numeric;
      if (k = 'lat' and abs(n) > 90) or (k = 'lng' and abs(n) > 180) or (k = 'miles' and (n <= 0 or n > 25000))
         or (k = 'added' and (n < 0 or n > 1000000000 or n <> trunc(n))) then return false; end if;
    elsif k = 'open' then
      if t <> 'boolean' then return false; end if;
    else return false;
    end if;
  end loop;
  return true;
exception when data_exception then return false;
end $$;

create or replace function horsegpt.event_fits(e horsegpt.events, w jsonb)
returns boolean language sql stable security definer set search_path = '' as $$
  select (coalesce(w ->> 'q', '') = '' or position(horsegpt.event_name_key(w ->> 'q') in horsegpt.event_name_key(e.name || ' ' || coalesce(e.venue, '') || ' ' || coalesce(e.city, '') || ' ' || coalesce(e.producer_name, ''))) > 0)
     and (jsonb_array_length(coalesce(w -> 'states', '[]')) = 0 or w -> 'states' ? e.state)
     and (jsonb_array_length(coalesce(w -> 'kinds', '[]')) = 0 or w -> 'kinds' ? e.kind)
     and (jsonb_array_length(coalesce(w -> 'disciplines', '[]')) = 0 or exists (select 1 from jsonb_array_elements_text(w -> 'disciplines') d where lower(d) in (select lower(x) from unnest(e.disciplines) x)))
     and (nullif(w ->> 'from', '') is null or coalesce(e.ends_on, e.starts_on) >= (w ->> 'from')::date) and (nullif(w ->> 'to', '') is null or e.starts_on <= (w ->> 'to')::date)
     and (coalesce(w ->> 'cover', '') = '' or lower(e.cover) = lower(w ->> 'cover')) and (coalesce(w ->> 'ground', '') = '' or lower(e.ground) = lower(w ->> 'ground'))
     and (coalesce(w ->> 'group', '') = '' or horsegpt.event_of_group(e.id, horsegpt.event_name_key(w ->> 'group')))
     and e.added_money_cents >= coalesce(nullif(w ->> 'added', '')::bigint, 0) * 100
     and (nullif(w ->> 'miles', '') is null or nullif(w ->> 'lat', '') is null or nullif(w ->> 'lng', '') is null
          or (e.lat is not null and e.lng is not null and horsegpt.event_miles((w ->> 'lat')::numeric, (w ->> 'lng')::numeric, e.lat, e.lng) <= (w ->> 'miles')::numeric));
$$;

CREATE OR REPLACE FUNCTION horsegpt.guard_entries()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare c horsegpt.classes%rowtype; e horsegpt.events%rowtype; v_runner boolean; v_n int;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select * into e from horsegpt.events where id = new.event_id;
  if c.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_CLASS: that class is not in this event' using errcode = '22023';
  end if;
  v_runner := horsegpt.can_staff_event(new.event_id) or (tg_op = 'UPDATE' and coalesce(current_setting('horsegpt.event_intake', true), 'off') = 'on');
  if tg_op = 'INSERT' then
    if not v_runner then
      if e.status not in ('published', 'live') or c.status <> 'open'
         or (e.entries_open_at is not null and now() < e.entries_open_at)
         or (e.entries_close_at is not null and now() > e.entries_close_at) then
        raise exception 'HG_ENTRIES_CLOSED: entries are not open for this class' using errcode = '22023';
      end if;
      if e.entry_terms is not null and new.terms_agreed_at is null then
        raise exception 'HG_AGREE: agree to the entry rules on the event''s page first' using errcode = '22023';
      end if;
      if new.terms_agreed_at is not null then new.terms_agreed_at := now(); end if;
      if c.entry_limit is not null then
        -- one entry at a time per class, so two people can't take the last spot
        perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('class_spots:' || new.class_id::text, 0));
        update horsegpt.event_waitlist w set status = 'taken', updated_at = now()
         where w.id = (select x.id from horsegpt.event_waitlist x where x.class_id = new.class_id and x.user_id = new.entrant_id and x.status = 'offered' and x.offered_until > now()
                       order by (x.animal_id is not distinct from new.animal_id) desc, x.created_at limit 1);
        if not found and horsegpt.class_spots_left(new.class_id) <= 0 then
          raise exception 'HG_CLASS_FULL: this class is full' using errcode = '22023';
        end if;
      end if;
      new.status := 'pending';
      new.back_number := null; new.draw_position := null; new.ride_at := null; new.drag_before := false;
      new.checked_in_at := null; new.scratched_at := null;
    end if;
    new.fee_cents := c.entry_fee_cents;
    if c.max_horses_per_rider is not null then
      select count(*) into v_n from horsegpt.entries x
      where x.class_id = new.class_id and x.status not in ('scratched', 'cancelled')
        and coalesce(x.rider_profile_id::text, nullif(lower(btrim(x.rider_name)), ''), x.entrant_id::text) = coalesce(new.rider_profile_id::text, nullif(lower(btrim(new.rider_name)), ''), new.entrant_id::text);
      if v_n >= c.max_horses_per_rider then
        raise exception 'HG_MAX_HORSES: % horses per rider in this class', c.max_horses_per_rider using errcode = '22023';
      end if;
    end if;
  else
    if new.event_id is distinct from old.event_id or new.class_id is distinct from old.class_id
       or (new.entrant_id is distinct from old.entrant_id
           and coalesce(current_setting('horsegpt.event_intake', true), 'off') <> 'on' -- handing an entry over goes through entry_requests
           and not (new.entrant_id is null and not exists (select 1 from auth.users u where u.id = old.entrant_id))) or new.fee_cents is distinct from old.fee_cents then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if not v_runner then
      if new.back_number is distinct from old.back_number or new.draw_position is distinct from old.draw_position
         or new.ride_at is distinct from old.ride_at or new.drag_before is distinct from old.drag_before
         or new.checked_in_at is distinct from old.checked_in_at
         or (new.status is distinct from old.status and not (new.status in ('scratched', 'cancelled')
             and old.status in ('pending', 'entered', 'paid'))) then
        raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
      end if;
    end if;
    if new.status = 'scratched' and old.status <> 'scratched' then new.scratched_at := now(); end if;
    if new.status = 'checked_in' and old.status <> 'checked_in' then new.checked_in_at := now(); end if;
  end if;
  if new.partner_entry_id is not null and not exists (
      select 1 from horsegpt.entries p where p.id = new.partner_entry_id and p.class_id = new.class_id and p.id <> new.id) then
    raise exception 'HG_BAD_PARTNER: the partner must be entered in the same class' using errcode = '22023';
  end if;
  return new;
end $$;

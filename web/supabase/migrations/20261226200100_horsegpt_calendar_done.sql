-- One Done for every screen, the AI and a team member: it writes the care record for every horse on the date, books the usual next one, and can be
-- undone. A date can be changed as a whole, from one day on, or for one day only. Dates missed in a row can be cleared in one go.
-- Replaces calendar_complete and _calendar_range_core: same arguments and same answers, with record_ids added. Additive.
-- Undo: supabase/undo/UNDO_20261226200100_horsegpt_calendar_done.sql

-- Which care record a calendar item writes when it is done. The words on the left are the ones the app's forms use.
create or replace function horsegpt._record_kind_for(p_record_kind text, p_kind text)
returns text language sql stable security definer set search_path = '' as $$
  select k.kind from horsegpt.care_record_kinds k
  where k.kind = coalesce(p_record_kind, case p_kind
    when 'medication' then 'medication_dose' when 'vitals' then 'measurement' when 'trim' then 'farrier' when 'reset' then 'farrier'
    when 'new_shoes' then 'farrier' when 'float' then 'dental' when 'dental_exam' then 'dental' when 'feed_plan' then 'feed_note'
    when 'supplement' then 'supplement_change'
    when 'vet_visit' then p_kind when 'illness' then p_kind when 'injury' then p_kind when 'therapy' then p_kind when 'weight' then p_kind
    when 'xray' then p_kind when 'vaccine' then p_kind when 'coggins' then p_kind when 'health_certificate' then p_kind when 'deworm' then p_kind
    when 'fecal_count' then p_kind when 'farrier' then p_kind when 'dental' then p_kind when 'lost_shoe' then p_kind when 'feed_change' then p_kind end)
  limit 1;
$$;

-- The usual next date after this kind of care, from the Admin settings. Null: there is no usual gap.
create or replace function horsegpt._usual_next(p_record_kind text, p_done date)
returns date language sql stable security definer set search_path = '' as $$
  select case p_record_kind
    when 'farrier' then p_done + 7 * horsegpt.setting_int('daysheet_farrier_weeks', 8)
    when 'dental' then (p_done + make_interval(months => horsegpt.setting_int('daysheet_dental_months', 12)))::date
    when 'coggins' then (p_done + make_interval(months => horsegpt.setting_int('daysheet_coggins_months', 12)))::date
    when 'deworm' then (p_done + make_interval(months => horsegpt.setting_int('daysheet_deworm_months', 6)))::date
    when 'fecal_count' then (p_done + make_interval(months => horsegpt.setting_int('daysheet_deworm_months', 6)))::date
    when 'vaccine' then (p_done + make_interval(months => horsegpt.setting_int('daysheet_vaccine_months', 12)))::date end;
$$;

-- Every horse on an item: the first one, then the rest.
create or replace function horsegpt._event_horses(p_event uuid)
returns uuid[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(x.animal_id order by x.first desc, x.at, x.animal_id), '{}')
  from (select h.animal_id, bool_or(h.first) as first, min(h.at) as at
        from (select e.animal_id, true as first, e.created_at as at from horsegpt.calendar_events e where e.id = p_event and e.animal_id is not null
              union all select a.animal_id, false, a.created_at from horsegpt.calendar_event_animals a where a.event_id = p_event) h
        group by h.animal_id) x;
$$;

-- The date a tap means: the planned date itself, or the planned date behind a date it was moved to. Another day can be moved onto a planned date at the same
-- time. The date then means the day that was planned there, and the other one is reached by its own planned date, which is what every list and page sends.
create or replace function horsegpt._planned_date(p_event uuid, p_at timestamptz)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                                                               p_at, p_at + interval '1 second') x where x.occurs_at = p_at) then p_at
    else coalesce((select co.occurs_at from horsegpt.calendar_occurrences co where co.event_id = p_event and co.moved_to = p_at and co.occurs_at <> p_at order by co.updated_at desc limit 1), p_at) end
  from horsegpt.calendar_events e where e.id = p_event;
$$;

-- May this person still be told about an item? Being given the job counts only while they are still on its barn or horse.
create or replace function horsegpt._event_still(p_user uuid, p_created_by uuid, p_barn uuid, p_animal uuid, p_area text, p_assignees uuid[], p_visibility text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt._event_can(p_user, p_created_by, p_barn, p_animal, p_area, '{}', p_visibility, false)
      or horsegpt._still_assigned(p_user, p_created_by, p_barn, p_animal, p_area, p_assignees, p_visibility);
$$;

-- A date changed on its own is skipped, and says which item took its place.
alter table horsegpt.calendar_occurrences add column if not exists replaced_by uuid references horsegpt.calendar_events (id) on delete set null;
comment on column horsegpt.calendar_occurrences.replaced_by is 'The item that took the place of this date when it was changed on its own.';
create index if not exists calendar_occurrences_replaced_by_idx on horsegpt.calendar_occurrences (replaced_by) where replaced_by is not null;

-- The item in the place of this date, as long as it is still on the calendar.
create or replace function horsegpt._replaced_by(p_event uuid, p_at timestamptz)
returns uuid language sql stable security definer set search_path = '' as $$
  select r.id from horsegpt.calendar_occurrences o join horsegpt.calendar_events r on r.id = o.replaced_by and r.status <> 'cancelled'
   where o.event_id = p_event and o.occurs_at = p_at;
$$;

-- What an app keeps beside a calendar item goes along when the item is copied. Nothing does yet: 20261226209100 adds what a barn keeps about a chore.
-- p_why: next (the date its own plan gives), sooner (a day picked by hand that comes before that), rest (the horses not done yet),
-- one (takes the place of the date p_at) or from (takes the place of p_at and every later date).
create or replace function horsegpt._event_copied(p_from uuid, p_to uuid, p_why text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$ begin end $$;

-- A copy of an item on another date, with its horses and everyone's alerts. People who can no longer be given the job are left off, and so are the
-- alerts of people who can no longer see it.
create or replace function horsegpt._event_copy(p_event uuid, p_starts timestamptz, p_horses uuid[], p_why text, p_at timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  insert into horsegpt.calendar_events (created_by, barn_id, animal_id, area_code, kind, title, notes, starts_at, ends_at, all_day, tz, repeat_after_done_days,
    record_kind, assignees, visibility, provider_id, place_id, equipment_id, source_table, source_id)
  select e.created_by, e.barn_id, p_horses[1], e.area_code, e.kind, e.title, e.notes, p_starts, p_starts + (e.ends_at - e.starts_at), e.all_day, e.tz, e.repeat_after_done_days,
    e.record_kind, array(select x.id from unnest(e.assignees) with ordinality x(id, n)
                         where x.id = e.created_by or horsegpt._event_still(x.id, e.created_by, e.barn_id, p_horses[1], e.area_code, e.assignees, e.visibility) order by x.n),
    e.visibility, e.provider_id, e.place_id, e.equipment_id, 'calendar_events', e.id
  from horsegpt.calendar_events e where e.id = p_event returning id into v_id;
  insert into horsegpt.calendar_event_animals (event_id, animal_id) select v_id, h from unnest(p_horses) h on conflict do nothing;
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel, until_done)
  select v_id, r.user_id, r.minutes_before, r.channel, r.until_done from horsegpt.event_reminders r join horsegpt.calendar_events n on n.id = v_id
   where r.event_id = p_event and horsegpt._event_still(r.user_id, n.created_by, n.barn_id, n.animal_id, n.area_code, n.assignees, n.visibility)
  on conflict do nothing;
  perform horsegpt._event_copied(p_event, v_id, p_why, p_at);
  return v_id;
end $$;

alter table horsegpt.event_reminders add column if not exists until_done boolean not null default false;
comment on column horsegpt.event_reminders.until_done is 'Ring again, after a wait, until the date is marked done or the alert is dismissed.';

create or replace function horsegpt.calendar_complete(p_event uuid, p_occurs_at timestamptz default null, p_action text default 'done', p_move_to timestamptz default null,
  p_note text default null, p_details jsonb default '{}'::jsonb, p_client_ref uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; o horsegpt.calendar_occurrences%rowtype; v_at timestamptz; v_status text;
        v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), ''); d jsonb := coalesce(p_details, '{}'::jsonb);
        v_kind text; v_area text; v_day date; v_next_on date; v_next uuid; v_rest uuid; v_all uuid[]; v_done uuid[]; v_can uuid[]; v_recs uuid[] := '{}'; v_rec uuid; h uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_action not in ('done', 'skip', 'move', 'reopen') then
    raise exception 'HG_BAD_ACTION: done, skip, move or reopen' using errcode = '22023';
  end if;
  if p_client_ref is not null and exists (select 1 from horsegpt.calendar_occurrences x where x.client_ref = p_client_ref) then
    return jsonb_build_object('event_id', p_event, 'duplicate', true);
  end if;
  select * into e from horsegpt.calendar_events where id = p_event for update;
  if not found or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if not ((horsegpt._still_assigned(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility))
          or horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true)) then
    raise exception 'HG_NOT_ALLOWED: you can see this item but not change it' using errcode = '42501';
  end if;
  v_at := horsegpt._planned_date(e.id, coalesce(p_occurs_at, e.starts_at));
  if not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval,
                   e.repeat_byday, e.repeat_count, e.repeat_until, v_at, v_at + interval '1 second') x where x.occurs_at = v_at) then
    raise exception 'HG_NO_SUCH_DATE: this item does not fall on that date' using errcode = '22023';
  end if;
  select * into o from horsegpt.calendar_occurrences where event_id = e.id and occurs_at = v_at;
  -- Another item is in the place of this date, so doing this one as well would count the same day twice. Skipped is what it already is.
  if p_action <> 'skip' and horsegpt._replaced_by(e.id, v_at) is not null then
    raise exception 'HG_CHANGED: this day was already changed on its own, so open that one instead' using errcode = '22023';
  end if;

  if p_action = 'move' then
    if p_move_to is null then raise exception 'HG_MOVE_TO: pick the new date' using errcode = '22023'; end if;
    insert into horsegpt.calendar_occurrences (event_id, occurs_at, moved_to, note, client_ref)
    values (e.id, v_at, p_move_to, v_note, p_client_ref)
    on conflict (event_id, occurs_at) do update set moved_to = excluded.moved_to, note = coalesce(excluded.note, calendar_occurrences.note);
    perform horsegpt._alerts_stop(e.id, v_at, o.moved_to);
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'moved_to', p_move_to);
  end if;

  if p_action = 'reopen' then
    -- Undo of a Done made within the last day also takes back what that Done wrote, as long as nobody has worked on it since.
    if o.status = 'done' and o.done_at > now() - interval '1 day' then
      update horsegpt.calendar_occurrences set record_id = null where id = o.id;
      -- What a Done writes gets the very time of that Done. The date alone doesn't tell: once an item was changed, a record made earlier can carry the date
      -- that another day of the item is on now. A record keeps the item and the date it was written for.
      delete from horsegpt.care_records r
       where r.created_by = o.done_by and r.created_at = o.done_at and r.version = 1 and cardinality(r.file_paths) = 0 and r.details ->> 'from_calendar' = 'true'
         and (r.calendar_event_id, (r.details ->> 'scheduled_for')::timestamptz) in (
           select e.id, v_at union all select f.calendar_event_id, (f.details ->> 'scheduled_for')::timestamptz from horsegpt.care_records f where f.id = o.record_id);
      update horsegpt.calendar_events n set status = 'cancelled'
       where n.source_table = 'calendar_events' and (n.source_id = e.id or (e.source_table = 'calendar_events' and n.source_id = e.source_id)) and n.id <> e.id
         and n.status = 'open' and n.version = 1 and n.created_at = o.done_at;
    end if;
    update horsegpt.calendar_occurrences set status = 'open', done_by = null, done_at = null where event_id = e.id and occurs_at = v_at;
    if e.repeat_freq = 'none' then
      update horsegpt.calendar_events set status = 'open', done_at = null, done_by = null where id = e.id;
    end if;
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', 'open');
  end if;

  v_status := case when p_action = 'done' then 'done' else 'skipped' end;
  -- A second tap on Done, or two people at once: the first one counts, and nothing is written twice.
  if v_status = 'done' and o.status = 'done' then
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', 'done', 'record_id', o.record_id, 'record_ids', '[]'::jsonb, 'next_event_id', null, 'duplicate', true);
  end if;

  if v_status = 'done' then
    v_all := horsegpt._event_horses(e.id);
    -- done_on, next_on, horses and record_kind steer this function; the rest of the details go on the record.
    if jsonb_typeof(d -> 'horses') = 'array' then
      select coalesce(array_agg(x), '{}') into v_done from unnest(v_all) x where d -> 'horses' ? x::text;
      if cardinality(v_done) = 0 then raise exception 'HG_NO_HORSE: pick at least one horse' using errcode = '22023'; end if;
    else v_done := v_all; end if;
    v_day := least(coalesce(nullif(d ->> 'done_on', '')::date, (now() at time zone e.tz)::date), (now() at time zone e.tz)::date + 1);
    if not horsegpt.real_day(v_day) or not horsegpt.real_day(nullif(d ->> 'next_on', '')::date) then
      raise exception 'HG_BAD_DATE: pick a real date' using errcode = '22023';
    end if;
    v_kind := horsegpt._record_kind_for(coalesce(e.record_kind, nullif(d ->> 'record_kind', '')), e.kind);
    select k.area_code into v_area from horsegpt.care_record_kinds k where k.kind = v_kind;
    if v_kind is not null then
      -- Whoever may add care for a horse may log it. A person given the job may too, when someone else made the date and that someone may still change the horse.
      -- A horse this person can't log stays due.
      v_can := array(select x from unnest(v_done) x where horsegpt._horse_can(v_me, x, v_area, true)
                     or (v_me = any (e.assignees) and e.visibility = 'shared' and v_me <> e.created_by and horsegpt._horse_can(e.created_by, x, v_area, true)));
      if cardinality(v_can) > 0 then v_done := v_can;
      elsif e.record_kind is not null and cardinality(v_done) > 0 and e.visibility = 'shared' then
        raise exception 'HG_NOT_ALLOWED: you can see this item but not change it' using errcode = '42501';
      end if;
    end if;
    if e.repeat_freq = 'none' then
      v_next_on := case when d ? 'next_on' then nullif(d ->> 'next_on', '')::date
                        when e.repeat_after_done_days is not null then v_day + e.repeat_after_done_days
                        when v_kind is not null and cardinality(v_done) > 0 then horsegpt._usual_next(v_kind, v_day) end;
    end if;
    if v_kind is not null then
      foreach h in array v_can loop
        insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, next_due_on, calendar_event_id, created_by)
        values (h, v_area, v_kind, v_day, left(coalesce(nullif(btrim(regexp_replace(e.title, '\s+due$', '', 'i')), ''), e.title), 200),
                (d - array['done_on', 'next_on', 'horses', 'record_kind']) || jsonb_build_object('from_calendar', true, 'scheduled_for', v_at)
                  || case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end
                  || case when e.kind <> v_kind and e.kind not in ('due', 'item', 'event', 'reminder') then jsonb_build_object('app_kind', e.kind) else '{}'::jsonb end,
                e.provider_id, v_next_on, e.id, v_me)
        returning id into v_rec;
        v_recs := v_recs || v_rec;
      end loop;
    end if;
  end if;

  insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, note, done_by, done_at, record_id, client_ref)
  values (e.id, v_at, v_status, v_note, v_me, now(), v_recs[1], p_client_ref)
  on conflict (event_id, occurs_at) do update
    set status = excluded.status, note = coalesce(excluded.note, calendar_occurrences.note), done_by = excluded.done_by,
        done_at = excluded.done_at, record_id = coalesce(excluded.record_id, calendar_occurrences.record_id);
  if e.repeat_freq = 'none' then
    update horsegpt.calendar_events set status = v_status, done_at = now(), done_by = v_me where id = e.id;
    if v_next_on is not null then
      v_next := horsegpt._event_copy(e.id, (v_next_on + (e.starts_at at time zone e.tz)::time) at time zone e.tz, v_done,
        case when nullif(d ->> 'next_on', '') is null or v_next_on >= v_day + e.repeat_after_done_days then 'next' else 'sooner' end, v_at);
    end if;
  end if;
  -- Some horses done, some not: the rest stay due on the same date.
  if v_status = 'done' and cardinality(v_done) < cardinality(v_all) then
    v_rest := horsegpt._event_copy(e.id, coalesce(o.moved_to, v_at), array(select x from unnest(v_all) x where x <> all (v_done)), 'rest', v_at);
  end if;
  perform horsegpt._alerts_stop(e.id, v_at, o.moved_to);
  return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', v_status, 'record_id', v_recs[1], 'record_ids', to_jsonb(v_recs),
                            'next_event_id', v_next, 'next_on', v_next_on, 'rest_event_id', v_rest);
end $$;

-- Alerts for a date that is done, skipped or moved stop, and the bell stops counting them.
create or replace function horsegpt._alerts_stop(p_event uuid, p_at timestamptz, p_moved timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.care_notifications set status = 'cancelled'
   where event_id = p_event and occurs_at in (p_at, p_moved) and status in ('pending', 'due')
     -- Another day of the item can be at the same time and still be open.
     and not horsegpt._alert_open(user_id, p_event, occurs_at);
  update horsegpt.notifications set read_at = now()
   where ref_kind = 'calendar_event' and ref_id = p_event and kind = 'care_due' and read_at is null;
end $$;

-- Same as before, and a filter on horses now finds a date by any horse on it, not only the first.
create or replace function horsegpt._calendar_range_core(p_from timestamptz, p_to timestamptz, p_barn uuid default null, p_animals uuid[] default null, p_areas text[] default null)
returns table (event_id uuid, occurs_at timestamptz, ends_at timestamptz, original_at timestamptz, occurrence_no integer, title text, kind text, area_code text, animal_id uuid,
  barn_id uuid, status text, all_day boolean, repeat_freq text, assignees uuid[], record_kind text, notes text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '400 days' then
    raise exception 'HG_RANGE: pick a range of up to 400 days' using errcode = '22023';
  end if;
  return query
  with ev as (
    select e.* from horsegpt.calendar_events e
    where e.status <> 'cancelled'
      -- same test as the calendar_events_select policy (row security is skipped inside this function)
      and horsegpt._event_can((select auth.uid()), e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false)
      and (p_barn is null or e.barn_id = p_barn or (e.animal_id is not null and horsegpt.animal_in_barn(e.animal_id, p_barn)))
      and (p_animals is null or e.animal_id = any (p_animals)
           or exists (select 1 from horsegpt.calendar_event_animals x where x.event_id = e.id and x.animal_id = any (p_animals)))
      and (p_areas is null or e.area_code = any (p_areas))
      and ((e.starts_at < p_to and (e.repeat_freq <> 'none' or coalesce(e.ends_at, e.starts_at) >= p_from))
           or exists (select 1 from horsegpt.calendar_occurrences m
                      where m.event_id = e.id and m.moved_to >= p_from and m.moved_to < p_to))
  ), occ0 as (
    select ev.id as eid, o.occurs_at as oat, o.idx as oidx
    from ev cross join lateral horsegpt._occurrences(ev.starts_at, ev.ends_at, ev.tz, ev.repeat_freq, ev.repeat_interval,
         ev.repeat_byday, ev.repeat_count, ev.repeat_until, p_from, p_to) o
    union all
    select m.event_id, m.occurs_at, null::int from horsegpt.calendar_occurrences m
    where m.moved_to >= p_from and m.moved_to < p_to and m.event_id in (select ev.id from ev)
  ), occ as (
    select occ0.eid, occ0.oat, max(occ0.oidx) as oidx from occ0 group by occ0.eid, occ0.oat
  )
  select ev.id, coalesce(co.moved_to, occ.oat), coalesce(co.moved_to, occ.oat) + coalesce(ev.ends_at - ev.starts_at, interval '0'),
         occ.oat, occ.oidx, ev.title, ev.kind, ev.area_code, ev.animal_id, ev.barn_id,
         coalesce(co.status, case when ev.repeat_freq = 'none' and ev.status in ('done', 'skipped') then ev.status else 'open' end),
         ev.all_day, ev.repeat_freq, ev.assignees, ev.record_kind, coalesce(co.note, ev.notes)
  from occ join ev on ev.id = occ.eid
  left join horsegpt.calendar_occurrences co on co.event_id = occ.eid and co.occurs_at = occ.oat
  where co.moved_to is null or (co.moved_to >= p_from and co.moved_to < p_to);
end $$;

-- Missed days of something that repeats, cleared in one go: every open date before p_before is skipped. Returns how many.
create or replace function horsegpt.calendar_catch_up(p_event uuid, p_before timestamptz)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_n int; v_to timestamptz := least(p_before, now() + interval '1 day');
begin
  if not horsegpt.today_on() then raise exception 'HG_OFF: Today is switched off' using errcode = '42501'; end if;
  select * into e from horsegpt.calendar_events where id = p_event for update;
  if not found or v_me is null or not ((horsegpt._still_assigned(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility))
      or horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true)) then
    raise exception 'HG_NOT_ALLOWED: you can''t change this item' using errcode = '42501';
  end if;
  if e.repeat_freq = 'none' then raise exception 'HG_NOT_REPEATING: this item has one date' using errcode = '22023'; end if;
  insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, done_by, done_at)
  select e.id, x.occurs_at, 'skipped', v_me, now()
  from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                             greatest(e.starts_at, now() - interval '400 days'), v_to) x
  where x.occurs_at < v_to
  on conflict (event_id, occurs_at) do update set status = 'skipped', done_by = excluded.done_by, done_at = excluded.done_at
    where calendar_occurrences.status = 'open' and coalesce(calendar_occurrences.moved_to, calendar_occurrences.occurs_at) < v_to;
  get diagnostics v_n = row_count;
  update horsegpt.care_notifications set status = 'cancelled' where event_id = e.id and occurs_at < v_to and status in ('pending', 'due');
  return v_n;
end $$;

-- Change an item. p_scope: all (every date), from (p_at and later; earlier dates and their history stay as they were), one (only p_at).
-- p_new holds the whole form, so a field left out goes back to empty. Returns the item that now holds p_at.
create or replace function horsegpt.calendar_save(p_event uuid, p_at timestamptz, p_scope text, p_new jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; n horsegpt.calendar_events%rowtype; o horsegpt.calendar_occurrences%rowtype; v_at timestamptz; v_horses uuid[]; v_old uuid[];
        v_id uuid; h uuid; v_no int; v_split boolean; v_redated boolean; v_from timestamptz;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.today_on() then raise exception 'HG_OFF: Today is switched off' using errcode = '42501'; end if;
  if p_scope not in ('all', 'from', 'one') then raise exception 'HG_SCOPE: all, from or one' using errcode = '22023'; end if;
  select * into e from horsegpt.calendar_events where id = p_event for update;
  if not found or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true) then
    raise exception 'HG_NOT_ALLOWED: only the person who added it, or someone who can edit the horse, can change it' using errcode = '42501';
  end if;
  v_at := horsegpt._planned_date(e.id, coalesce(p_at, e.starts_at));
  select x.idx into v_no from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                                                    v_at, v_at + interval '1 second') x where x.occurs_at = v_at;
  if v_no is null then raise exception 'HG_NO_SUCH_DATE: this item does not fall on that date' using errcode = '22023'; end if;

  n := e;
  n.title := p_new ->> 'title'; n.notes := nullif(p_new ->> 'notes', ''); n.area_code := p_new ->> 'area_code';
  n.starts_at := (p_new ->> 'starts_at')::timestamptz; n.ends_at := (p_new ->> 'ends_at')::timestamptz; n.all_day := (p_new ->> 'all_day')::boolean; n.tz := p_new ->> 'tz';
  n.repeat_freq := coalesce(p_new ->> 'repeat_freq', 'none'); n.repeat_interval := coalesce((p_new ->> 'repeat_interval')::int, 1);
  n.repeat_byday := case when jsonb_typeof(p_new -> 'repeat_byday') = 'array' then array(select x::smallint from jsonb_array_elements_text(p_new -> 'repeat_byday') x) end;
  n.repeat_count := (p_new ->> 'repeat_count')::int; n.repeat_until := (p_new ->> 'repeat_until')::date; n.repeat_after_done_days := (p_new ->> 'repeat_after_done_days')::int;
  n.visibility := coalesce(p_new ->> 'visibility', e.visibility); n.barn_id := (p_new ->> 'barn_id')::uuid;
  n.assignees := array(select x::uuid from jsonb_array_elements_text(coalesce(p_new -> 'assignees', '[]'::jsonb)) x);
  v_horses := array(select x::uuid from jsonb_array_elements_text(coalesce(p_new -> 'horses', '[]'::jsonb)) x);
  v_old := horsegpt._event_horses(e.id);
  -- A horse this person can't see isn't on their form, so it stays on the item.
  v_horses := v_horses || array(select x from unnest(v_old) x where x <> all (v_horses) and not (horsegpt.can_see_horse(x) or horsegpt.can_view_animal(x)));
  n.animal_id := v_horses[1];
  -- The first horse decides who sees the item, so it stays first while it is still on it.
  if e.animal_id = any (v_horses) then n.animal_id := e.animal_id; end if;
  if n.kind in ('personal', 'reminder') then n.kind := case when n.visibility = 'private' then 'personal' else 'reminder' end; end if;
  if not horsegpt._event_can(v_me, e.created_by, n.barn_id, n.animal_id, n.area_code, '{}', n.visibility, true) then
    raise exception 'HG_NOT_ALLOWED: you can''t put it there' using errcode = '42501';
  end if;
  foreach h in array v_horses loop
    if h <> all (v_old) and not horsegpt._horse_can(v_me, h, n.area_code, true) then
      raise exception 'HG_NOT_ALLOWED: you can''t add dates for one of those horses' using errcode = '42501';
    end if;
  end loop;

  if e.repeat_freq = 'none' then p_scope := 'all'; end if;
  v_split := p_scope = 'from' and v_at > e.starts_at;
  if p_scope = 'one' then
    n.repeat_freq := 'none'; n.repeat_byday := null; n.repeat_count := null; n.repeat_until := null; n.repeat_after_done_days := null;
  end if;

  if p_scope = 'one' or v_split then
    if v_split then
      -- Changed in the middle of a day, the earlier times of that day stay with the old item, so it ends after a number of times, and 1,000 is the most it can hold.
      if e.repeat_freq = 'hourly' and v_no > 1001 and ((v_at - make_interval(hours => e.repeat_interval)) at time zone e.tz)::date = (v_at at time zone e.tz)::date then
        raise exception 'HG_SPLIT: pick the first one of a day, and change it from there on' using errcode = '22023';
      end if;
      if n.repeat_count is not null and n.repeat_count = e.repeat_count then n.repeat_count := greatest(1, e.repeat_count - v_no + 1); end if;
    else
      -- A second save of the same day, from another tab or another person, would leave two items in the place of one.
      if horsegpt._replaced_by(e.id, v_at) is not null then
        raise exception 'HG_CHANGED: this day was already changed on its own, so open that one instead' using errcode = '22023';
      end if;
    end if;
    -- The part of a series that goes on from here starts out on the old date and gets the new one below, together with everything kept about its days.
    v_from := case when v_split then v_at else n.starts_at end;
    v_id := horsegpt._event_copy(e.id, v_from, v_horses, p_scope, v_at);
    -- What was done stays done: a day that was marked done goes along to the item that now holds it, with who did it, the note and the record it wrote.
    if n.repeat_freq = 'none' then
      update horsegpt.calendar_occurrences set event_id = v_id, occurs_at = v_from, moved_to = null, replaced_by = null where event_id = e.id and occurs_at = v_at and status = 'done' returning * into o;
      if found then update horsegpt.calendar_events set status = 'done', done_at = o.done_at, done_by = o.done_by where id = v_id; end if;
    end if;
    if v_split then
      -- So do the later days that were done, skipped or moved. A day that was only moved goes back to its planned date when the plan itself changes.
      update horsegpt.calendar_occurrences set event_id = v_id where event_id = e.id and occurs_at >= v_at;
      if n.starts_at <> v_at or n.repeat_freq <> e.repeat_freq or n.repeat_interval <> e.repeat_interval or n.repeat_byday is distinct from e.repeat_byday then
        delete from horsegpt.calendar_occurrences where event_id = v_id and status = 'open';
      end if;
      if e.repeat_freq = 'hourly' and v_no <= 1001 then update horsegpt.calendar_events set repeat_until = null, repeat_count = v_no - 1 where id = e.id;
      else update horsegpt.calendar_events set repeat_until = (v_at at time zone e.tz)::date - 1, repeat_count = null where id = e.id; end if;
    else
      insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, note, done_by, done_at, replaced_by) values (e.id, v_at, 'skipped', 'Changed for this day only', v_me, now(), v_id)
      on conflict (event_id, occurs_at) do update set status = 'skipped', note = excluded.note, done_by = excluded.done_by, done_at = excluded.done_at, replaced_by = excluded.replaced_by;
    end if;
  else
    v_id := e.id;
    v_redated := n.starts_at <> e.starts_at or n.repeat_freq <> e.repeat_freq or n.repeat_interval <> e.repeat_interval or n.repeat_byday is distinct from e.repeat_byday;
    if v_redated then
      -- The plan starts over from the new date, so a day moved under the old plan no longer applies.
      delete from horsegpt.calendar_occurrences where event_id = e.id and status = 'open';
    end if;
  end if;

  update horsegpt.calendar_events set title = n.title, notes = n.notes, area_code = n.area_code, kind = n.kind, starts_at = n.starts_at, ends_at = n.ends_at, all_day = n.all_day,
    tz = n.tz, repeat_freq = n.repeat_freq, repeat_interval = n.repeat_interval, repeat_byday = n.repeat_byday, repeat_count = n.repeat_count, repeat_until = n.repeat_until,
    repeat_after_done_days = n.repeat_after_done_days, visibility = n.visibility, barn_id = n.barn_id, animal_id = n.animal_id, assignees = n.assignees,
    record_kind = case when n.area_code = e.area_code then e.record_kind end
  where id = v_id;
  delete from horsegpt.calendar_event_animals where event_id = v_id and animal_id <> all (v_horses);
  insert into horsegpt.calendar_event_animals (event_id, animal_id) select v_id, x from unnest(v_horses) x on conflict do nothing;
  if v_id <> e.id then
    insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel, until_done)
    select v_id, r.user_id, r.minutes_before, r.channel, r.until_done from horsegpt.event_reminders r where r.event_id = e.id on conflict do nothing;
  end if;
  -- People taken off the item get no more alerts for it. Alerts waiting to ring are worked out again from the new date.
  delete from horsegpt.event_reminders r where r.event_id = v_id
    and not horsegpt._event_still(r.user_id, e.created_by, n.barn_id, n.animal_id, n.area_code, n.assignees, n.visibility);
  update horsegpt.care_notifications set status = 'cancelled' where event_id = e.id and status in ('pending', 'due') and (v_id = e.id or occurs_at >= v_at);
  return v_id;
end $$;

-- One item with everything its screen shows: the date asked for (or the one that matters now), its horses and people by name, the dates that come
-- next, how many were missed, who did the last ones, the member's own alerts, and what the member may do. Null: no such item for this member.
create or replace function horsegpt.calendar_item(p_event uuid, p_at timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; o horsegpt.calendar_occurrences%rowtype; v_at timestamptz; v_day timestamptz;
        v_change boolean; v_shown timestamptz; v_status text;
begin
  if not horsegpt.today_on() then return null; end if;
  select * into e from horsegpt.calendar_events where id = p_event;
  if not found or v_me is null or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then return null; end if;
  v_change := horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true);
  v_day := date_trunc('day', now() at time zone e.tz) at time zone e.tz;
  v_at := horsegpt._planned_date(e.id, coalesce(p_at, e.starts_at));
  if e.repeat_freq = 'none' then v_at := e.starts_at;
  elsif p_at is null or not exists (select 1 from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                                      v_at, v_at + interval '1 second') x where x.occurs_at = v_at) then
    v_at := coalesce(
      (select x.occurs_at from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, v_day, v_day + interval '800 days') x
        left join horsegpt.calendar_occurrences c on c.event_id = e.id and c.occurs_at = x.occurs_at
        where x.occurs_at >= v_day and coalesce(c.status, 'open') = 'open' order by x.occurs_at limit 1),
      (select max(x.occurs_at) from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, v_day - interval '400 days', v_day) x),
      e.starts_at);
  end if;
  select * into o from horsegpt.calendar_occurrences c where c.event_id = e.id and c.occurs_at = v_at;
  v_shown := coalesce(o.moved_to, v_at);
  v_status := case when e.status = 'cancelled' then 'removed' when e.repeat_freq = 'none' and e.status in ('done', 'skipped') then e.status else coalesce(o.status, 'open') end;
  return jsonb_build_object(
    'id', e.id, 'title', e.title, 'notes', e.notes, 'kind', e.kind, 'area', e.area_code, 'record_kind', horsegpt._record_kind_for(e.record_kind, e.kind),
    'occurs_at', v_at, 'at', v_shown, 'ends_at', v_shown + (e.ends_at - e.starts_at), 'starts_at', e.starts_at, 'moved', o.moved_to is not null, 'all_day', e.all_day, 'tz', e.tz,
    'status', v_status, 'done_at', coalesce(o.done_at, e.done_at), 'done_by', case when v_status in ('done', 'skipped') then horsegpt.display_name(coalesce(o.done_by, e.done_by)) end, 'note', o.note,
    -- What took the place of this date: which item only when the member may see it.
    'replaced', (select jsonb_build_object('id', case when horsegpt._event_can(v_me, r.created_by, r.barn_id, r.animal_id, r.area_code, r.assignees, r.visibility, false) then r.id end)
                 from horsegpt.calendar_events r where r.id = horsegpt._replaced_by(e.id, v_at)),
    'repeat_freq', e.repeat_freq, 'repeat_interval', e.repeat_interval, 'repeat_byday', e.repeat_byday, 'repeat_count', e.repeat_count, 'repeat_until', e.repeat_until,
    'repeat_after_done_days', e.repeat_after_done_days, 'visibility', e.visibility, 'barn_id', e.barn_id, 'barn', (select p.name from horsegpt.profiles p where p.id = e.barn_id),
    'mine', e.created_by = v_me, 'added_by', horsegpt.display_name(e.created_by), 'source_table', e.source_table, 'source_id', e.source_id,
    'can_change', v_change, 'can_do', v_change or (horsegpt._still_assigned(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)),
    'horses', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', coalesce(nullif(btrim(a.barn_name), ''), a.name)) order by h.n), '[]'::jsonb)
               from unnest(horsegpt._event_horses(e.id)) with ordinality h(id, n) join horsegpt.animals a on a.id = h.id
               where horsegpt.can_see_horse(a.id) or horsegpt.can_view_animal(a.id)),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', coalesce(horsegpt.display_name(x.id), 'A member')) order by x.n), '[]'::jsonb) from unnest(e.assignees) with ordinality x(id, n)),
    'usual_next', case when e.repeat_freq = 'none' then horsegpt._usual_next(horsegpt._record_kind_for(e.record_kind, e.kind), (now() at time zone e.tz)::date) end,
    'next', (select coalesce(jsonb_agg(x.at order by x.at), '[]'::jsonb) from (
               select coalesce(c.moved_to, r.occurs_at) as at from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                 greatest(v_day, v_at + interval '1 second'), greatest(v_day, v_at) + interval '800 days') r
               left join horsegpt.calendar_occurrences c on c.event_id = e.id and c.occurs_at = r.occurs_at
               where e.repeat_freq <> 'none' and r.occurs_at > v_at and coalesce(c.status, 'open') = 'open' order by 1 limit 4) x),
    'missed', case when e.repeat_freq = 'none' then 0 else (
               select count(*) from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, v_day - interval '365 days', v_day) r
               left join horsegpt.calendar_occurrences c on c.event_id = e.id and c.occurs_at = r.occurs_at
               where coalesce(c.moved_to, r.occurs_at) < v_day and coalesce(c.status, 'open') = 'open') end,
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('minutes', r.minutes_before, 'channel', r.channel, 'until_done', r.until_done) order by r.minutes_before desc, r.channel), '[]'::jsonb)
               from horsegpt.event_reminders r where r.event_id = e.id and r.user_id = v_me),
    'history', (with recursive chain(id, up, n) as (
                 select e.id, case when e.source_table = 'calendar_events' then e.source_id end, 0
                 union all select b.id, case when b.source_table = 'calendar_events' then b.source_id end, chain.n + 1
                   from chain join horsegpt.calendar_events b on b.id = chain.up
                  where chain.n < 24 and horsegpt._event_can(v_me, b.created_by, b.barn_id, b.animal_id, b.area_code, b.assignees, b.visibility, false))
               select coalesce(jsonb_agg(jsonb_build_object('at', x.at, 'status', x.status, 'by', horsegpt.display_name(x.done_by), 'done_at', x.done_at, 'note', x.note, 'record_id', x.record_id) order by x.done_at desc), '[]'::jsonb)
               from (select coalesce(c.moved_to, c.occurs_at) as at, c.status, c.done_by, c.done_at, c.note, c.record_id from chain join horsegpt.calendar_occurrences c on c.event_id = chain.id
                     where c.status in ('done', 'skipped') and not (c.event_id = e.id and c.occurs_at = v_at) order by c.done_at desc nulls last limit 12) x));
end $$;

revoke all on function horsegpt._record_kind_for(text, text), horsegpt._usual_next(text, date), horsegpt._event_horses(uuid), horsegpt._planned_date(uuid, timestamptz), horsegpt._replaced_by(uuid, timestamptz),
  horsegpt._event_still(uuid, uuid, uuid, uuid, text, uuid[], text), horsegpt._event_copy(uuid, timestamptz, uuid[], text, timestamptz), horsegpt._event_copied(uuid, uuid, text, timestamptz), horsegpt._alerts_stop(uuid, timestamptz, timestamptz), horsegpt.calendar_catch_up(uuid, timestamptz),
  horsegpt.calendar_save(uuid, timestamptz, text, jsonb), horsegpt.calendar_item(uuid, timestamptz) from public, anon, authenticated;
grant execute on function horsegpt.calendar_catch_up(uuid, timestamptz), horsegpt.calendar_save(uuid, timestamptz, text, jsonb), horsegpt.calendar_item(uuid, timestamptz) to authenticated;

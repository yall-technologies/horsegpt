-- The calendar and Barn Manager together: a chore is the same chore whichever screen changes it or marks it done.
-- 1) A calendar item made out of a chore (one day changed, this day onward, the next one after Done) keeps the chore's place, count, photo rule, points, client and price.
-- 2) Done on the calendar asks for the photo, gives the points and bills the client as Done in Barn does. The bill is made in one place, once for each date
--    the chore was planned for, so using both screens can't bill it twice. Taking a Done back, on either screen, takes the unbilled charge back.
-- 3) A chore's day is the day at the barn, not the day in UTC, for bills and for the days on a kid's score.
-- 4) A day keeps what it had when the rest of the item gets another time: done, skipped, started, or changed on its own. So nothing is done, billed, logged or
--    given points a second time. This goes for every calendar item, a medication too.
-- Replaces _event_copied (20261226200100), barn_kid_scores (20261226201200), chore_report (20261226201300) and chore_reopen (20261226201400); same arguments and same answers.
-- Adds one column. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226209100_horsegpt_group4_chores.sql

-- The time zone a chore's days are counted in: the one it was made in. It stays when somebody changes the chore from another time zone, so a day keeps its date.
alter table horsegpt.chore_details add column if not exists tz text;
comment on column horsegpt.chore_details.tz is 'The time zone the days of this chore are counted in for bills and points. Taken from the calendar item when the row is made, and kept.';
create or replace function horsegpt.chore_details_tz() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then new.tz := old.tz;
  elsif new.tz is null then select e.tz into new.tz from horsegpt.calendar_events e where e.id = new.event_id;
  end if;
  return new;
end $$;
create trigger chore_details_tz before insert or update on horsegpt.chore_details for each row execute function horsegpt.chore_details_tz();

-- The day at the barn that a chore's date falls on.
create or replace function horsegpt._chore_day(p_event uuid, p_at timestamptz)
returns date language sql stable security definer set search_path = '' as $$
  select (p_at at time zone coalesce(horsegpt._known_tz(d.tz), horsegpt._known_tz(e.tz), 'UTC'))::date
    from horsegpt.calendar_events e left join horsegpt.chore_details d on d.event_id = e.id where e.id = p_event;
$$;

-- What Barn keeps about a chore goes along to the copy. A chore that was taken to another barn leaves its price and rules behind, as before.
create or replace function horsegpt._event_copied(p_from uuid, p_to uuid, p_why text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.chore_details%rowtype;
begin
  -- What was reported on a day goes with the item that now holds it: who, how many, the photo and the points. calendar_save takes the done marks along.
  if p_why = 'one' then
    update horsegpt.chore_reports r set event_id = p_to, occurs_at = n.starts_at from horsegpt.calendar_events n where n.id = p_to and r.event_id = p_from and r.occurs_at = p_at;
  elsif p_why = 'from' then
    update horsegpt.chore_reports r set event_id = p_to where r.event_id = p_from and r.occurs_at >= p_at;
  end if;
  select x.* into d from horsegpt.chore_details x join horsegpt.calendar_events e on e.id = x.event_id and e.barn_id = x.barn_id where x.event_id = p_from;
  if not found then return; end if;
  -- How often a priced chore comes up is part of its price (guard_priced_repeat), so a sooner next one needs money access too.
  if p_why = 'sooner' and d.charge_cents > 0 and not horsegpt.barn_can(d.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: this chore has a price, so only somebody with money access can book the next one sooner' using errcode = '42501';
  end if;
  -- Some horses are still to do: the whole price and the points came with the first Done.
  if p_why = 'rest' then d.client_user_id := null; d.charge_cents := null; d.points := 0; end if;
  insert into horsegpt.chore_details (barn_id, event_id, place_id, count_total, needs_photo, for_kids, points, for_title, client_user_id, animal_id, charge_cents, tz, created_by)
  values (d.barn_id, p_to, d.place_id, d.count_total, d.needs_photo, d.for_kids, d.points, d.for_title,
    -- A client who left stays on a priced chore, so the save stops and says so; without a price the name just drops off.
    case when d.charge_cents > 0 or horsegpt._barn_access(d.client_user_id, d.barn_id, 'any') then d.client_user_id end,
    case when horsegpt.animal_in_barn(d.animal_id, d.barn_id) then d.animal_id end, d.charge_cents, d.tz, d.created_by);
  -- Dates that were already billed go with the item that now holds them, so marking one done again doesn't bill it again.
  if p_why in ('one', 'from') then
    update horsegpt.barn_charges set from_id = p_to
     where from_id = p_from and from_kind = 'chore' and (on_date = horsegpt._chore_day(p_from, p_at) or (p_why = 'from' and on_date > horsegpt._chore_day(p_from, p_at)));
  end if;
  -- This day was changed on its own before, billed, and that item was taken off the calendar: the bill goes to the new one.
  if p_why = 'one' then
    update horsegpt.barn_charges c set from_id = p_to from horsegpt.calendar_occurrences o
     where o.event_id = p_from and o.occurs_at = p_at and c.from_id = o.replaced_by and c.from_kind = 'chore';
  end if;
end $$;

-- When an item gets another time, a day that was done, skipped, started or changed on its own would come up again as if nothing had happened. What is kept about
-- a day goes to the new time on that same day, counted where the chore was made. Something that repeats by the hour comes up more than once a day, so there each
-- date shifts as much as the first one did. A day the new plan no longer has keeps its history as it was; one that was only moved goes back to the plan.
create or replace function horsegpt.calendar_days_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_tz text; x record;
begin
  select coalesce(horsegpt._known_tz((select d.tz from horsegpt.chore_details d where d.event_id = new.id)), horsegpt._known_tz(old.tz), 'UTC') into v_tz;
  for x in
    with had as (select o.occurs_at from horsegpt.calendar_occurrences o where o.event_id = new.id and o.status <> 'open'
                 union select r.occurs_at from horsegpt.chore_reports r where r.event_id = new.id),
    looked as (
      select h.occurs_at as was, h.occurs_at + (new.starts_at - old.starts_at) as lo, h.occurs_at + (new.starts_at - old.starts_at) + interval '1 second' as hi from had h where new.repeat_freq = 'hourly'
      union all select h.occurs_at, d at time zone v_tz, (d + interval '1 day') at time zone v_tz from had h cross join lateral date_trunc('day', h.occurs_at at time zone v_tz) d where new.repeat_freq not in ('hourly', 'none')
      -- A date that comes up once is the same date wherever it goes.
      union all select h.occurs_at, new.starts_at, new.starts_at + interval '1 second' from had h where new.repeat_freq = 'none' and old.repeat_freq = 'none' and h.occurs_at = old.starts_at),
    pairs as (
      select l.was, (select min(o.occurs_at) from horsegpt._occurrences(new.starts_at, null, new.tz, new.repeat_freq, new.repeat_interval, new.repeat_byday, new.repeat_count, new.repeat_until, l.lo, l.hi) o
                      where o.occurs_at >= l.lo) as now_at from looked l),
    -- Two kept dates for one new one, from an older change: the one that is on the new time already, or else the last one, counts.
    best as (select distinct on (q.now_at) q.was, q.now_at from pairs q where q.now_at is not null order by q.now_at, (q.was = q.now_at) desc, q.was desc)
    select b.was, b.now_at from best b where b.was <> b.now_at order by case when b.now_at > b.was then b.was end desc, b.was
  loop
    continue when exists (select 1 from horsegpt.calendar_occurrences o where o.event_id = new.id and o.occurs_at = x.now_at and o.status <> 'open')
      or exists (select 1 from horsegpt.chore_reports r where r.event_id = new.id and r.occurs_at = x.now_at);
    delete from horsegpt.calendar_occurrences o where o.event_id = new.id and o.occurs_at = x.now_at;
    update horsegpt.calendar_occurrences o set occurs_at = x.now_at where o.event_id = new.id and o.occurs_at = x.was and o.status <> 'open';
    update horsegpt.chore_reports r set occurs_at = x.now_at where r.event_id = new.id and r.occurs_at = x.was;
  end loop;
  delete from horsegpt.calendar_occurrences o where o.event_id = new.id and o.status = 'open'
    and not exists (select 1 from horsegpt._occurrences(new.starts_at, null, new.tz, new.repeat_freq, new.repeat_interval, new.repeat_byday, new.repeat_count, new.repeat_until,
                                                        o.occurs_at, o.occurs_at + interval '1 second') k where k.occurs_at = o.occurs_at);
  return null;
end $$;
create trigger calendar_events_days_follow after update of starts_at, tz, repeat_freq, repeat_interval, repeat_byday, repeat_count, repeat_until on horsegpt.calendar_events
  for each row when ((old.starts_at, old.tz, old.repeat_freq, old.repeat_interval, old.repeat_byday, old.repeat_count, old.repeat_until)
      is distinct from (new.starts_at, new.tz, new.repeat_freq, new.repeat_interval, new.repeat_byday, new.repeat_count, new.repeat_until))
  execute function horsegpt.calendar_days_follow();

-- What counts as one billable day together with this date: a day that was changed on its own and the item that took its place, and, for something that comes up
-- more than once a day, the item it went on as when it was changed in the middle of a day. No day given: any date of that item.
create or replace function horsegpt._chore_same_day(p_event uuid, p_at timestamptz)
returns table (event_id uuid, on_day date) language sql stable security definer set search_path = '' as $$
  with recursive t (id, d) as (
    select p_event, horsegpt._chore_day(p_event, p_at)
    union
    select x.id, x.d from t cross join lateral (
      select o.replaced_by as id, case when r.repeat_freq <> 'none' then horsegpt._chore_day(r.id, r.starts_at) end as d
        from horsegpt.calendar_occurrences o join horsegpt.calendar_events r on r.id = o.replaced_by where o.event_id = t.id and horsegpt._chore_day(t.id, o.occurs_at) = t.d
      union all
      select o.event_id, horsegpt._chore_day(o.event_id, o.occurs_at)
        from horsegpt.calendar_occurrences o join horsegpt.calendar_events m on m.id = o.replaced_by where o.replaced_by = t.id and (m.repeat_freq = 'none' or t.d = horsegpt._chore_day(m.id, m.starts_at))
      union all
      select c.id, t.d from horsegpt.calendar_events f join horsegpt.calendar_events c on c.source_table = 'calendar_events' and c.source_id = f.id
       where f.id = t.id and 'hourly' in (c.repeat_freq, f.repeat_freq) and not exists (select 1 from horsegpt.calendar_occurrences o where o.event_id = f.id and o.replaced_by = c.id)
      union all
      select f.id, t.d from horsegpt.calendar_events c join horsegpt.calendar_events f on c.source_table = 'calendar_events' and f.id = c.source_id
       where c.id = t.id and 'hourly' in (c.repeat_freq, f.repeat_freq) and not exists (select 1 from horsegpt.calendar_occurrences o where o.event_id = f.id and o.replaced_by = c.id)) x)
  select t.id, t.d from t;
$$;

-- The one place a chore is billed: once for each day it was planned for.
create or replace function horsegpt._chore_bill(p_event uuid, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.barn_charges (barn_id, client_user_id, animal_id, description, cents, on_date, from_kind, from_id, created_by)
  select e.barn_id, d.client_user_id, case when horsegpt.animal_in_barn(d.animal_id, e.barn_id) then d.animal_id end, left(e.title, 200), d.charge_cents, horsegpt._chore_day(p_event, p_at), 'chore', e.id, (select auth.uid())
    from horsegpt.chore_details d join horsegpt.calendar_events e on e.id = d.event_id
   where d.event_id = p_event and e.barn_id is not null and d.client_user_id is not null and d.charge_cents > 0
     and not exists (select 1 from horsegpt.barn_charges c join horsegpt._chore_same_day(p_event, p_at) s on s.event_id = c.from_id and (s.on_day is null or s.on_day = c.on_date));
$$;

-- A date was marked done, or put back, on any screen.
create or replace function horsegpt.chore_date_done() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d horsegpt.chore_details%rowtype; v_barn uuid; v_was text := case when tg_op = 'UPDATE' then old.status end;
begin
  if new.status = 'done' and v_was is distinct from 'done' then
    select x.* into d from horsegpt.chore_details x where x.event_id = new.event_id;
    select e.barn_id into v_barn from horsegpt.calendar_events e where e.id = new.event_id;
    if d.id is null or v_barn is null then return null; end if;
    if not exists (select 1 from horsegpt.chore_reports r where r.event_id = new.event_id and r.occurs_at = new.occurs_at and r.state = 'done') then
      if d.needs_photo then
        raise exception 'HG_PHOTO: this chore needs a photo when it is done. Mark it done in Barn, under Team and chores, and add the photo there' using errcode = '22023';
      end if;
      if horsegpt._barn_access(new.done_by, v_barn, 'any') then
        insert into horsegpt.chore_reports (barn_id, event_id, occurs_at, user_id, state, points, created_by)
        values (v_barn, new.event_id, new.occurs_at, new.done_by, 'done', case when d.for_kids then d.points else 0 end, new.done_by)
        on conflict (event_id, occurs_at, user_id) do update set state = 'done', points = excluded.points;
      end if;
    end if;
    perform horsegpt._chore_bill(new.event_id, new.occurs_at);
  elsif new.status = 'open' and v_was = 'done' then
    delete from horsegpt.chore_reports r where r.event_id = new.event_id and r.occurs_at = new.occurs_at;
    -- A chore that comes up once has one charge, whatever day it was billed on before it was moved.
    -- Something that comes up more than once a day has one charge for the day, which stays as long as another time of that day is still done.
    if not exists (select 1 from horsegpt.calendar_occurrences o join horsegpt._chore_same_day(new.event_id, new.occurs_at) s on s.event_id = o.event_id
                   where o.status = 'done' and o.id <> new.id and (s.on_day is null or s.on_day = horsegpt._chore_day(o.event_id, o.occurs_at))) then
      delete from horsegpt.barn_charges c where c.from_kind = 'chore' and c.invoice_id is null
        and (exists (select 1 from horsegpt._chore_same_day(new.event_id, new.occurs_at) s where s.event_id = c.from_id and (s.on_day is null or s.on_day = c.on_date))
          or (c.from_id = new.event_id and exists (select 1 from horsegpt.calendar_events e where e.id = new.event_id and e.repeat_freq = 'none')
              and not exists (select 1 from horsegpt.barn_charges o where o.from_id = new.event_id and o.id <> c.id)));
    end if;
  end if;
  return null;
end $$;
create trigger calendar_occurrences_chore_done after insert or update of status on horsegpt.calendar_occurrences for each row execute function horsegpt.chore_date_done();

-- Start or finish a chore, as before. What was reported is written first, and the calendar's Done then bills it.
create or replace function horsegpt.chore_report(p_event uuid, p_occurs_at timestamptz, p_state text default 'done', p_count integer default null, p_photo text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; d horsegpt.chore_details%rowtype; v_id uuid; v_photo text := nullif(btrim(coalesce(p_photo, '')), ''); v_at timestamptz;
begin
  if p_state not in ('doing', 'done') then raise exception 'HG_STATE: started or done' using errcode = '22023'; end if;
  select * into e from horsegpt.calendar_events c where c.id = p_event for update;
  if e.id is null or e.barn_id is null or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such chore' using errcode = '42501';
  end if;
  select * into d from horsegpt.chore_details x where x.event_id = p_event;
  if v_photo is not null and v_photo not like 'barn/' || e.barn_id::text || '/%' then raise exception 'HG_PHOTO: add the photo again' using errcode = '22023'; end if;
  if p_state = 'done' and d.needs_photo and v_photo is null then raise exception 'HG_PHOTO: this chore needs a photo when it is done' using errcode = '22023'; end if;
  -- The planned date, as the calendar keeps it, also when the chore was moved to another day.
  v_at := horsegpt._planned_date(p_event, p_occurs_at);
  if not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, v_at, v_at + interval '1 second') o where o.occurs_at = v_at) then
    raise exception 'HG_NO_SUCH_DATE: this chore does not fall on that date' using errcode = '22023';
  end if;
  insert into horsegpt.chore_reports (barn_id, event_id, occurs_at, user_id, state, count_done, photo_path, note, points, created_by)
  values (e.barn_id, p_event, v_at, v_me, p_state, p_count, v_photo, nullif(left(btrim(coalesce(p_note, '')), 500), ''),
    -- The points go once for each time the chore comes up, to whoever finished it first.
    case when p_state = 'done' and d.for_kids and not exists (select 1 from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = v_at and r.user_id <> v_me and r.points > 0) then d.points else 0 end, v_me)
  on conflict (event_id, occurs_at, user_id) do update set state = excluded.state, count_done = coalesce(excluded.count_done, chore_reports.count_done),
    photo_path = coalesce(excluded.photo_path, chore_reports.photo_path), note = coalesce(excluded.note, chore_reports.note), points = excluded.points
  returning id into v_id;
  if p_state = 'done' then
    perform horsegpt.calendar_complete(p_event, v_at, 'done', null, p_note);
    -- It was done already, before it had a price: it bills now.
    perform horsegpt._chore_bill(p_event, v_at);
  end if;
  return v_id;
end $$;

-- Put a chore back, started or finished, as before: the calendar takes the points and the unbilled charge of a finished one back.
create or replace function horsegpt.chore_reopen(p_event uuid, p_occurs_at timestamptz) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.calendar_complete(p_event, p_occurs_at, 'reopen');
  delete from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = horsegpt._planned_date(p_event, p_occurs_at);
end $$;

-- Kid helpers with fun points, as before, with the days counted at the barn.
create or replace function horsegpt.barn_kid_scores(p_barn uuid) returns table (user_id uuid, first_name text, points bigint, done bigint, last_on date, days date[])
language plpgsql stable security definer set search_path to '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_team boolean := horsegpt.barn_can(p_barn, 'team');
begin
  perform horsegpt.barn_switch('barn_kid_chores');
  return query
  select r.user_id, a.first_name, sum(r.points), count(*), max(y.d), array_agg(distinct y.d order by y.d desc)
    from horsegpt.chore_reports r join horsegpt.chore_details d on d.event_id = r.event_id and d.for_kids join horsegpt.accounts a on a.user_id = r.user_id
    cross join lateral (select horsegpt._chore_day(r.event_id, r.occurs_at) as d) y
   where r.barn_id = p_barn and r.state = 'done' and (v_team or r.user_id = v_me or horsegpt.is_linked_parent(v_me, r.user_id))
   group by r.user_id, a.first_name order by sum(r.points) desc, a.first_name;
end $$;

revoke all on function horsegpt._chore_bill(uuid, timestamptz), horsegpt._chore_same_day(uuid, timestamptz), horsegpt._chore_day(uuid, timestamptz), horsegpt.chore_date_done(), horsegpt.chore_details_tz(), horsegpt.calendar_days_follow() from public, anon, authenticated;

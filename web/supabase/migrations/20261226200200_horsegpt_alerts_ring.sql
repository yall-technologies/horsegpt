-- Alerts that always ring. A moved date rings again, an alert set too late rings at once, a snoozed alert comes back without moving the date, and an alert can
-- repeat until the job is done. Alerts also show in the bell, wait out quiet hours, and a morning summary lists the day. Runs inside care_tick, which the
-- database already runs every 5 minutes. Additive. Undo: supabase/undo/UNDO_20261226200200_horsegpt_alerts_ring.sql
alter table horsegpt.care_notifications add column if not exists rings integer not null default 1;
comment on column horsegpt.care_notifications.rings is 'How many times this alert has rung.';

-- When an alert rings. A date with no time counts from the all-day hour of that day, not from midnight.
create or replace function horsegpt._ring_at(p_at timestamptz, p_all_day boolean, p_tz text, p_minutes integer)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when p_all_day
    then ((p_at at time zone z.tz)::date + make_time(horsegpt.setting_int('daysheet_all_day_alert_hour', 8), 0, 0)) at time zone z.tz
    else p_at end - make_interval(mins => p_minutes)
  from (select coalesce(horsegpt._known_tz(p_tz), 'UTC') as tz) z;
$$;

-- Queues the alerts of the next day or so. Returns how many.
create or replace function horsegpt._alerts_queue()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  with live as (
    select r.id as rid, r.user_id, r.channel, e.id as eid, e.animal_id, e.title, o.occurs_at as at, e.all_day,
           horsegpt._ring_at(o.occurs_at, e.all_day, e.tz, r.minutes_before) as ring
    from horsegpt.event_reminders r
    join horsegpt.calendar_events e on e.id = r.event_id and e.status = 'open'
    cross join lateral horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
           now() - interval '1 day', now() + interval '50 hours' + make_interval(mins => r.minutes_before)) o
    where horsegpt.real_date(e.ends_at)
      and not exists (select 1 from horsegpt.calendar_occurrences co where co.event_id = e.id and co.occurs_at = o.occurs_at and (co.status <> 'open' or co.moved_to is not null))
      and horsegpt._event_still(r.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)
    union all
    select r.id, r.user_id, r.channel, e.id, e.animal_id, e.title, co.moved_to, e.all_day, horsegpt._ring_at(co.moved_to, e.all_day, e.tz, r.minutes_before)
    from horsegpt.calendar_occurrences co
    join horsegpt.calendar_events e on e.id = co.event_id and e.status = 'open'
    join horsegpt.event_reminders r on r.event_id = e.id
    where co.status = 'open' and co.moved_to > now() - interval '1 day' and co.moved_to < now() + interval '50 hours' + make_interval(mins => r.minutes_before)
      and horsegpt._event_still(r.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)
  ), on_time as (
    select rid, user_id, channel, eid, animal_id, title, at, ring from live where ring >= now() - interval '1 hour' and ring < now() + interval '26 hours'
  ), late as (
    -- The alert's own time was already gone when it was set, and the thing itself hasn't happened yet: ring now, once per person and way.
    select distinct on (l.user_id, l.eid, l.channel) l.rid, l.user_id, l.channel, l.eid, l.animal_id, l.title, l.at, now() as ring
    from live l
    where l.ring < now() - interval '1 hour' and case when l.all_day then l.at + interval '12 hours' else l.at end > now()
      and not exists (select 1 from live x where x.user_id = l.user_id and x.eid = l.eid and x.channel = l.channel and x.at = l.at and x.ring >= now() - interval '1 hour')
      and not exists (select 1 from horsegpt.care_notifications n where n.user_id = l.user_id and n.event_id = l.eid and n.channel = l.channel and n.occurs_at = l.at and n.status <> 'cancelled')
    order by l.user_id, l.eid, l.channel, l.at, l.ring desc
  ), every_one as (
    select distinct on (w.rid, w.at) w.* from (select * from on_time union all select * from late) w order by w.rid, w.at, w.ring
  )
  insert into horsegpt.care_notifications (user_id, kind, channel, reminder_id, event_id, occurs_at, title, due_at)
  select w.user_id, 'care_due', w.channel, w.rid, w.eid, w.at,
         left(coalesce((select coalesce(a.barn_name, a.name) || ': ' from horsegpt.animals a
                         where a.id = w.animal_id and (a.visibility = 'members' or horsegpt._horse_can(w.user_id, a.id, null, false))), '') || w.title, 300), w.ring
  from every_one w
  on conflict (reminder_id, occurs_at) where reminder_id is not null
  do update set status = 'pending', due_at = excluded.due_at, title = excluded.title, marked_due_at = null, rings = 1
    where care_notifications.status = 'cancelled' and excluded.due_at >= now() - interval '1 hour';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- The planned date an alert is about. An alert keeps the time it rings for, and another day can be moved onto a planned date at the same time: the day planned
-- there comes first, and once that one is done, skipped or moved away, the alert is about the day that was moved there.
create or replace function horsegpt._alert_date(p_event uuid, p_at timestamptz)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select case when horsegpt._planned_date(p_event, p_at) = p_at
                and exists (select 1 from horsegpt.calendar_occurrences own where own.event_id = p_event and own.occurs_at = p_at and (own.status <> 'open' or own.moved_to <> p_at))
    then coalesce((select co.occurs_at from horsegpt.calendar_occurrences co where co.event_id = p_event and co.moved_to = p_at and co.occurs_at <> p_at and co.status = 'open' order by co.occurs_at limit 1), p_at)
    else horsegpt._planned_date(p_event, p_at) end;
$$;

-- My alerts that went off, each with its planned date, so Done on an alert marks the right day.
create or replace function horsegpt.my_alert_dates()
returns table (id uuid, planned_at timestamptz) language sql stable security definer set search_path = '' as $$
  select n.id, horsegpt._alert_date(n.event_id, n.occurs_at) from horsegpt.care_notifications n
   where horsegpt.today_on() and n.user_id = (select auth.uid()) and n.channel = 'app' and n.status in ('due', 'sent') and n.event_id is not null
   order by n.due_at desc limit 200;
$$;

-- Puts one alert in the member's bell too, and on their phone once phone alerts are on. An alert that is also emailed doesn't email twice.
create or replace function horsegpt._alert_bell(p_user uuid, p_event uuid, p_title text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare e horsegpt.calendar_events%rowtype; v_id uuid; v_tz text;
begin
  select * into e from horsegpt.calendar_events where id = p_event;
  if not found then return; end if;
  v_tz := coalesce(horsegpt._known_tz(e.tz), 'UTC');
  v_id := horsegpt.notify(p_user, 'reminders', 'care_due', p_title,
    to_char(p_at at time zone v_tz, case when e.all_day then 'FMDay, FMMonth FMDD' else 'FMDay, FMMonth FMDD, FMHH12:MI AM' end),
    '/calendar/' || e.id || '?at=' || to_char(horsegpt._alert_date(e.id, p_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), null, 'calendar_event', e.id);
  if v_id is not null and exists (select 1 from horsegpt.event_reminders r where r.event_id = e.id and r.user_id = p_user and r.channel = 'email') then
    update horsegpt.notifications set email_state = 'none' where id = v_id;
  end if;
end $$;

-- Is this alert still wanted: the item and that date are open, the date is still on the plan or was moved there, and the person may still be told about it.
create or replace function horsegpt._alert_open(p_user uuid, p_event uuid, p_at timestamptz)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horsegpt.calendar_events e
     where e.id = p_event and e.status = 'open'
       and horsegpt._event_still(p_user, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)
       and (exists (select 1 from horsegpt.calendar_occurrences co where co.event_id = e.id and co.moved_to = p_at and co.status = 'open')
            or (exists (select 1 from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                                                            p_at, p_at + interval '1 second') x where x.occurs_at = p_at)
                and not exists (select 1 from horsegpt.calendar_occurrences co
                                 where co.event_id = e.id and co.occurs_at = p_at and (co.status <> 'open' or co.moved_to <> p_at)))));
$$;

-- Rings what is due. Quiet hours hold an alert until they end, unless the thing itself happens before then. Safety alerts never wait.
create or replace function horsegpt._alerts_ring()
returns integer language plpgsql security definer set search_path = '' as $$
declare n record; v_n int := 0; v_again interval := make_interval(mins => horsegpt.setting_int('daysheet_repeat_alert_min', 120));
begin
  for n in
    update horsegpt.care_notifications c set status = 'due', marked_due_at = now()
     where c.status = 'pending' and c.due_at <= now()
       and (c.kind <> 'care_due' or horsegpt._quiet_until(c.user_id, now()) is null
            or (c.occurs_at < horsegpt._quiet_until(c.user_id, now()) and not exists (select 1 from horsegpt.calendar_events e where e.id = c.event_id and e.all_day)))
    returning c.id, c.user_id, c.kind, c.channel, c.event_id, c.occurs_at, c.title
  loop
    v_n := v_n + 1;
    if n.kind = 'care_due' and n.channel = 'app' then perform horsegpt._alert_bell(n.user_id, n.event_id, n.title, n.occurs_at); end if;
  end loop;
  -- Keep reminding me until it is done, skipped, moved or removed, or I can no longer see it. Dismissing the alert stops it too.
  for n in
    update horsegpt.care_notifications c set status = 'due', due_at = now(), marked_due_at = now(), rings = c.rings + 1
      from horsegpt.event_reminders r
     where r.id = c.reminder_id and r.until_done and c.status in ('due', 'sent') and c.occurs_at <= now()
       and c.rings < horsegpt.setting_int('daysheet_repeat_alert_times', 3)
       and coalesce(c.marked_due_at, c.sent_at, c.due_at) <= now() - v_again and horsegpt._quiet_until(c.user_id, now()) is null
       and horsegpt._alert_open(c.user_id, c.event_id, c.occurs_at)
    returning c.id, c.user_id, c.kind, c.channel, c.event_id, c.occurs_at, c.title
  loop
    v_n := v_n + 1;
    if n.channel = 'app' then perform horsegpt._alert_bell(n.user_id, n.event_id, 'Not marked done yet: ' || n.title, n.occurs_at); end if;
  end loop;
  return v_n;
end $$;

-- What one member has open between two moments: how many, and the first one's name and time.
create or replace function horsegpt._day_count(p_user uuid, p_from timestamptz, p_to timestamptz, p_daily boolean)
returns table (n integer, first_title text, first_at timestamptz, first_all_day boolean) language sql stable security definer set search_path = '' as $$
  with mine as (
    select e.* from horsegpt.calendar_events e
    where e.status = 'open' and horsegpt.real_date(e.ends_at) and (p_daily or e.repeat_freq not in ('hourly', 'daily'))
      -- A date planned for later can have been moved forward into these days.
      and (e.starts_at < p_to or exists (select 1 from horsegpt.calendar_occurrences mv where mv.event_id = e.id and mv.status = 'open' and mv.moved_to >= p_from and mv.moved_to < p_to))
      and (e.created_by = p_user or p_user = any (e.assignees) or e.animal_id in (select a.id from horsegpt.animals a where a.owner_id = p_user))
      and horsegpt._event_still(p_user, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)
  ), dates as (
    select m.id, m.title, m.all_day, coalesce(co.moved_to, o.occurs_at) as at
    from mine m cross join lateral horsegpt._occurrences(m.starts_at, null, m.tz, m.repeat_freq, m.repeat_interval, m.repeat_byday, m.repeat_count, m.repeat_until, p_from, p_to) o
    left join horsegpt.calendar_occurrences co on co.event_id = m.id and co.occurs_at = o.occurs_at
    where coalesce(co.status, 'open') = 'open'
    union
    select m.id, m.title, m.all_day, co.moved_to from mine m join horsegpt.calendar_occurrences co on co.event_id = m.id and co.status = 'open' and co.moved_to is not null
  ), inside as (select d.* from dates d where d.at >= p_from and d.at < p_to)
  select (select count(*)::int from inside), i.title, i.at, i.all_day from (select 1) one
  left join lateral (select * from inside order by inside.all_day desc, inside.at limit 1) i on true;
$$;

-- The morning summary: one line in the bell, only on a day with something due or overdue. One per member per day.
create or replace function horsegpt._morning_summaries()
returns integer language plpgsql security definer set search_path = '' as $$
declare m record; d record; o record; v_n int := 0; v_start timestamptz; v_id uuid; v_title text;
begin
  for m in
    select a.user_id, t.* from horsegpt.accounts a cross join lateral horsegpt._alert_times(a.user_id) t
    where a.status = 'active' and t.morning_on
      and (exists (select 1 from horsegpt.calendar_events e where e.created_by = a.user_id and e.status = 'open')
           or exists (select 1 from horsegpt.calendar_events e where e.assignees @> array[a.user_id] and e.status = 'open')
           or exists (select 1 from horsegpt.animals h join horsegpt.calendar_events e on e.animal_id = h.id and e.status = 'open' where h.owner_id = a.user_id))
      -- A half-hour window, so one missed run of the timer doesn't lose the day.
      and now() >= ((now() at time zone t.tz)::date + t.morning_at) at time zone t.tz
      and now() < ((now() at time zone t.tz)::date + t.morning_at) at time zone t.tz + interval '30 minutes'
  loop
    v_start := (now() at time zone m.tz)::date::timestamp at time zone m.tz;
    continue when exists (select 1 from horsegpt.notifications n where n.user_id = m.user_id and n.kind = 'morning_summary' and n.created_at >= v_start);
    select * into d from horsegpt._day_count(m.user_id, v_start, v_start + interval '1 day', true);
    select * into o from horsegpt._day_count(m.user_id, v_start - interval '14 days', v_start, false);
    continue when d.n = 0 and o.n = 0;
    v_title := case when d.n = 0 then 'Nothing new today' when d.n = 1 then '1 thing today' else d.n || ' things today' end
               || case when o.n > 0 then ', ' || o.n || ' overdue' else '' end;
    v_id := horsegpt.notify(m.user_id, 'reminders', 'morning_summary', v_title,
      case when d.n > 0 then 'First: ' || d.first_title || case when d.first_all_day then '' else ', ' || to_char(d.first_at at time zone m.tz, 'FMHH12:MI AM') end
           else 'Oldest: ' || o.first_title end, '/today');
    if v_id is not null then
      update horsegpt.notifications set email_state = case when m.morning_email then 'pending' else 'none' end where id = v_id;
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

create or replace function horsegpt.care_tick()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_new int; v_cancel int; v_due int; v_inv int; v_safe int; v_morning int;
begin
  v_new := horsegpt._alerts_queue();

  -- An alert whose date is done, skipped, removed or no longer on the plan never rings, nor one for a person who can no longer see the item.
  update horsegpt.care_notifications n set status = 'cancelled'
   where n.status in ('pending', 'due') and n.event_id is not null
     and (exists (select 1 from horsegpt.calendar_occurrences co
                  where co.event_id = n.event_id and co.occurs_at = n.occurs_at and (co.status <> 'open' or (co.moved_to is not null and co.moved_to <> n.occurs_at))
                    -- Unless another day of the item was moved to that time and is still open.
                    and not exists (select 1 from horsegpt.calendar_occurrences mv where mv.event_id = n.event_id and mv.moved_to = n.occurs_at and mv.occurs_at <> n.occurs_at and mv.status = 'open'))
          or exists (select 1 from horsegpt.calendar_events e where e.id = n.event_id and (e.status <> 'open'
                        or not horsegpt._event_still(n.user_id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)))
          or (n.status = 'pending' and exists (select 1 from horsegpt.calendar_events e where e.id = n.event_id
                and not exists (select 1 from horsegpt._occurrences(e.starts_at, null, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until,
                                                                    n.occurs_at, n.occurs_at + interval '1 second') x where x.occurs_at = n.occurs_at)
                and not exists (select 1 from horsegpt.calendar_occurrences co where co.event_id = e.id and co.moved_to = n.occurs_at))));
  get diagnostics v_cancel = row_count;

  v_due := horsegpt._alerts_ring();
  v_morning := horsegpt._morning_summaries();

  with o as (
    update horsegpt.client_invoices i set status = 'overdue'
     where i.status = 'sent' and i.due_on < current_date
    returning i.id, i.barn_id, i.client_user_id, i.number)
  insert into horsegpt.care_notifications (user_id, kind, channel, ref_id, title, due_at, status, marked_due_at)
  select u.uid, 'invoice_overdue', 'app', o.id, left('Invoice ' || coalesce(o.number, '') || ' is overdue', 300), now(), 'due', now()
  from o join horsegpt.profiles p on p.id = o.barn_id
  cross join lateral (values (p.owner_id), (o.client_user_id)) u(uid)
  on conflict do nothing;
  get diagnostics v_inv = row_count;

  v_safe := horsegpt_lockbox.safety_tick();
  return jsonb_build_object('queued', v_new, 'cancelled', v_cancel, 'due', v_due, 'invoice_notices', v_inv, 'safety_alerts', v_safe, 'morning', v_morning);
end $$;

-- Tell me again later. The date itself stays where it is.
create or replace function horsegpt.reminder_snooze(p_id uuid, p_until timestamptz)
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare n record;
begin
  if not horsegpt.today_on() then raise exception 'HG_OFF: Today is switched off' using errcode = '42501'; end if;
  if p_until is null or p_until <= now() or p_until > now() + make_interval(days => horsegpt.setting_int('daysheet_snooze_max_days', 60)) then
    raise exception 'HG_SNOOZE: pick a later time' using errcode = '22023';
  end if;
  update horsegpt.care_notifications set status = 'pending', due_at = p_until, marked_due_at = null
   where id = p_id and user_id = (select auth.uid()) and kind = 'care_due' and status in ('due', 'sent', 'seen')
  returning event_id into n;
  if not found then raise exception 'HG_NOT_FOUND: that alert is gone' using errcode = '42501'; end if;
  update horsegpt.notifications set read_at = now()
   where user_id = (select auth.uid()) and ref_kind = 'calendar_event' and ref_id = n.event_id and kind = 'care_due' and read_at is null;
  return p_until;
end $$;

create or replace function horsegpt.reminder_dismiss(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  update horsegpt.care_notifications set status = 'seen'
   where id = p_id and user_id = (select auth.uid()) and status in ('due', 'sent', 'pending') returning event_id into v_event;
  update horsegpt.notifications set read_at = now()
   where user_id = (select auth.uid()) and ref_kind = 'calendar_event' and ref_id = v_event and kind = 'care_due' and read_at is null;
end $$;

-- My alerts on one date, all ways at once. p_people: people given the job who have no alerts of their own yet get the same ones; they can change or stop theirs.
create or replace function horsegpt.calendar_alerts_set(p_event uuid, p_minutes integer[], p_channels text[], p_until_done boolean default false, p_people uuid[] default '{}')
returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_minutes int[]; v_who uuid[];
begin
  if not horsegpt.today_on() then raise exception 'HG_OFF: Today is switched off' using errcode = '42501'; end if;
  select * into e from horsegpt.calendar_events where id = p_event;
  if not found or v_me is null or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(p_channels) c where c not in ('app', 'email')) then
    raise exception 'HG_CHANNEL: app or email (text messages are not on yet)' using errcode = '22023';
  end if;
  select coalesce(array_agg(distinct m), '{}') into v_minutes from unnest(p_minutes) m where m is not null;
  if cardinality(v_minutes) > horsegpt.setting_int('daysheet_alerts_max', 5) then
    raise exception 'HG_TOO_MANY: that is more alerts than one date can have' using errcode = '22023';
  end if;
  -- Someone else is only ever added by a person who can edit the item, and only for a job they were given.
  select array_agg(distinct x) into v_who from unnest(p_people) x
   where x <> v_me and x = any (e.assignees) and horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true)
     and not exists (select 1 from horsegpt.event_reminders r where r.event_id = e.id and r.user_id = x);
  -- An alert that stays keeps its id, so it doesn't ring a second time.
  delete from horsegpt.event_reminders r where r.event_id = e.id and r.user_id = v_me and not (r.minutes_before = any (v_minutes) and r.channel = any (p_channels));
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel, until_done)
  select e.id, w, m, c, coalesce(p_until_done, false) from unnest(v_me || coalesce(v_who, '{}')) w, unnest(v_minutes) m, unnest(p_channels) c
  on conflict (event_id, user_id, minutes_before, channel) do update set until_done = excluded.until_done;
  return cardinality(v_minutes);
end $$;

-- Quiet hours hold notice emails too. Safety and account notices go out at any hour.
create or replace function horsegpt.svc_notice_emails(p_limit integer)
returns table (id uuid, email text, title text, body text, link text)
language sql stable security definer set search_path = '' as $$
  select n.id, u.email, n.title, n.body, n.link
  from horsegpt.notifications n join auth.users u on u.id = n.user_id
  join horsegpt.accounts a on a.user_id = n.user_id and a.status = 'active'
  where n.email_state = 'pending' and n.read_at is null and u.email is not null and horsegpt.member_emails_on()
    and n.created_at > horsegpt.email_cutoff()
    and n.created_at <= now() - make_interval(mins => coalesce(horsegpt.setting_int('notice_email_wait_minutes'), 5))
    and (n.category in ('safety', 'account') or horsegpt._quiet_until(n.user_id, now()) is null)
  order by (n.category = 'safety') desc, n.created_at limit greatest(1, least(coalesce(p_limit, 100), 1000));
$$;

-- And phone alerts, once those are on. A notice made in quiet hours waits in the bell and doesn't buzz.
create or replace function horsegpt.queue_push()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.show_in_app or not horsegpt.phone_alerts_on() then return null; end if;
  if new.category not in ('safety', 'account') and new.kind <> 'care_due' and horsegpt._quiet_until(new.user_id, now()) is not null then return null; end if;
  insert into horsegpt_lockbox.push_queue (notification_id, device_id)
  select new.id, d.id from horsegpt.push_devices d
   where d.user_id = new.user_id
     and coalesce((select p.push from horsegpt.notification_prefs p where p.user_id = new.user_id and p.category = new.category), true)
     and (new.actor is null or not horsegpt.is_test_account(new.actor) or horsegpt.is_test_account(new.user_id))
  on conflict do nothing;
  return null;
end $$;

-- The next date a care record books (or the day a paper runs out) gets the usual alert, so it never goes by in silence. A member who picks an alert
-- in the same save keeps only that one, and a date that comes back with a record that was taken off keeps the alerts it had.
alter table horsegpt.event_reminders add column if not exists usual boolean not null default false;
comment on column horsegpt.event_reminders.usual is 'The app set this alert, the member did not pick it.';
create or replace function horsegpt._record_date_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel, usual)
  values (new.id, new.created_by, horsegpt.setting_int('daysheet_default_alert_day_min', 0), 'app', true) on conflict do nothing;
  return null;
end $$;
create trigger calendar_events_record_alert after insert on horsegpt.calendar_events for each row
  when (new.source_table = 'care_records' and new.kind in ('due', 'expires') and new.created_at >= now()) execute function horsegpt._record_date_alert();
create or replace function horsegpt._picked_alert_wins()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.event_reminders r where r.event_id = new.event_id and r.user_id = new.user_id and r.usual and r.created_at >= now();
  return new;
end $$;
create trigger event_reminders_picked_wins before insert on horsegpt.event_reminders for each row
  when (not new.usual) execute function horsegpt._picked_alert_wins();

revoke all on function horsegpt._record_date_alert(), horsegpt._picked_alert_wins(), horsegpt._ring_at(timestamptz, boolean, text, integer), horsegpt._alerts_queue(), horsegpt._alert_open(uuid, uuid, timestamptz), horsegpt._alert_bell(uuid, uuid, text, timestamptz), horsegpt._alert_date(uuid, timestamptz), horsegpt.my_alert_dates(), horsegpt._alerts_ring(),
  horsegpt._day_count(uuid, timestamptz, timestamptz, boolean), horsegpt._morning_summaries(), horsegpt.reminder_snooze(uuid, timestamptz),
  horsegpt.calendar_alerts_set(uuid, integer[], text[], boolean, uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.my_alert_dates(), horsegpt.reminder_snooze(uuid, timestamptz), horsegpt.calendar_alerts_set(uuid, integer[], text[], boolean, uuid[]) to authenticated;

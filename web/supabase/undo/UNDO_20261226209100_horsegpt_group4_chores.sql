-- Undo of 20261226209100_horsegpt_group4_chores.sql: a changed chore no longer takes its price and rules along, and Done on the calendar no longer bills. Bills already made stay.
drop trigger if exists calendar_occurrences_chore_done on horsegpt.calendar_occurrences;
drop trigger if exists calendar_events_days_follow on horsegpt.calendar_events;
drop trigger if exists chore_details_tz on horsegpt.chore_details;
drop function if exists horsegpt.chore_date_done(), horsegpt._chore_bill(uuid, timestamptz), horsegpt._chore_same_day(uuid, timestamptz), horsegpt.calendar_days_follow(), horsegpt.chore_details_tz(), horsegpt._chore_bill_moved(uuid, date, date);
create or replace function horsegpt.chore_bills_once() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if exists (select 1 from horsegpt.chore_details d where d.event_id = new.from_id and d.barn_id <> new.barn_id)
     or (exists (select 1 from horsegpt.calendar_events e where e.id = new.from_id and e.repeat_freq = 'none')
         and exists (select 1 from horsegpt.barn_charges c where c.from_id = new.from_id and c.from_kind = 'chore')) then
    return null;
  end if;
  return new;
end $$;
drop index if exists horsegpt.barn_charges_from_idx;
alter table horsegpt.barn_charges drop column if exists chore_day;
create or replace function horsegpt.barn_kid_scores(p_barn uuid) returns table (user_id uuid, first_name text, points bigint, done bigint, last_on date, days date[])
language plpgsql stable security definer set search_path to '' as $$
#variable_conflict use_column
declare v_me uuid := (select auth.uid()); v_team boolean := horsegpt.barn_can(p_barn, 'team');
begin
  perform horsegpt.barn_switch('barn_kid_chores');
  return query
  select r.user_id, a.first_name, sum(r.points), count(*), max(r.occurs_at)::date, array_agg(distinct r.occurs_at::date order by r.occurs_at::date desc)
    from horsegpt.chore_reports r join horsegpt.chore_details d on d.event_id = r.event_id and d.for_kids join horsegpt.accounts a on a.user_id = r.user_id
   where r.barn_id = p_barn and r.state = 'done' and (v_team or r.user_id = v_me or horsegpt.is_linked_parent(v_me, r.user_id))
   group by r.user_id, a.first_name order by sum(r.points) desc, a.first_name;
end $$;
drop function if exists horsegpt._chore_day(uuid, timestamptz);
alter table horsegpt.chore_details drop column if exists tz;
create or replace function horsegpt._event_copied(p_from uuid, p_to uuid, p_why text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$ begin end $$;
create or replace function horsegpt.chore_report(p_event uuid, p_occurs_at timestamptz, p_state text default 'done', p_count integer default null, p_photo text default null, p_note text default null) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; d horsegpt.chore_details%rowtype; v_id uuid; v_photo text := nullif(btrim(coalesce(p_photo, '')), '');
begin
  if p_state not in ('doing', 'done') then raise exception 'HG_STATE: started or done' using errcode = '22023'; end if;
  select * into e from horsegpt.calendar_events c where c.id = p_event;
  if e.id is null or e.barn_id is null or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such chore' using errcode = '42501';
  end if;
  select * into d from horsegpt.chore_details x where x.event_id = p_event;
  if v_photo is not null and v_photo not like 'barn/' || e.barn_id::text || '/%' then raise exception 'HG_PHOTO: add the photo again' using errcode = '22023'; end if;
  if p_state = 'done' and d.needs_photo and v_photo is null then raise exception 'HG_PHOTO: this chore needs a photo when it is done' using errcode = '22023'; end if;
  if p_state = 'done' then perform horsegpt.calendar_complete(p_event, p_occurs_at, 'done', null, p_note);
  elsif not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval, e.repeat_byday, e.repeat_count, e.repeat_until, p_occurs_at, p_occurs_at + interval '1 second') o where o.occurs_at = p_occurs_at) then
    raise exception 'HG_NO_SUCH_DATE: this chore does not fall on that date' using errcode = '22023';
  end if;
  insert into horsegpt.chore_reports (barn_id, event_id, occurs_at, user_id, state, count_done, photo_path, note, points, created_by)
  values (e.barn_id, p_event, p_occurs_at, v_me, p_state, p_count, v_photo, nullif(left(btrim(coalesce(p_note, '')), 500), ''), 
    -- The points go once for each time the chore comes up, to whoever finished it first.
    case when p_state = 'done' and d.for_kids and not exists (select 1 from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at and r.user_id <> v_me and r.points > 0) then d.points else 0 end, v_me)
  on conflict (event_id, occurs_at, user_id) do update set state = excluded.state, count_done = coalesce(excluded.count_done, chore_reports.count_done),
    photo_path = coalesce(excluded.photo_path, chore_reports.photo_path), note = coalesce(excluded.note, chore_reports.note), points = excluded.points
  returning id into v_id;
  if p_state = 'done' and d.client_user_id is not null and coalesce(d.charge_cents, 0) > 0
     and not exists (select 1 from horsegpt.barn_charges c where c.from_id = p_event and c.on_date = p_occurs_at::date) then
    insert into horsegpt.barn_charges (barn_id, client_user_id, animal_id, description, cents, on_date, from_kind, from_id, created_by)
    values (e.barn_id, d.client_user_id, d.animal_id, left(e.title, 200), d.charge_cents, p_occurs_at::date, 'chore', p_event, v_me);
  end if;
  return v_id;
end $$;
create or replace function horsegpt.chore_reopen(p_event uuid, p_occurs_at timestamptz) returns void
language plpgsql security definer set search_path to '' as $$
begin
  perform horsegpt.calendar_complete(p_event, p_occurs_at, 'reopen');
  delete from horsegpt.chore_reports r where r.event_id = p_event and r.occurs_at = p_occurs_at;
  delete from horsegpt.barn_charges c where c.from_id = p_event and c.invoice_id is null
    and (c.on_date = p_occurs_at::date
         or (exists (select 1 from horsegpt.calendar_events e where e.id = p_event and e.repeat_freq = 'none')
             and not exists (select 1 from horsegpt.barn_charges o where o.from_id = p_event and o.id <> c.id)));
end $$;

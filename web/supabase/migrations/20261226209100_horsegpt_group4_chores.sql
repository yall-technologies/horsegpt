-- The calendar and Barn Manager together: a chore is the same chore whichever screen changes it or marks it done.
-- 1) A calendar item made out of a chore (one day changed, this day onward, the next one after Done) keeps the chore's place, count, photo rule, points, client and price.
-- 2) Done on the calendar asks for the photo, gives the points and bills the client as Done in Barn does. The bill is made in one place, once for each date
--    the chore was planned for, so using both screens can't bill it twice. Taking a Done back, on either screen, takes the unbilled charge back.
-- Replaces _event_copied (20261226200100), chore_report (20261226201300) and chore_reopen (20261226201400); same arguments and same answers. Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226209100_horsegpt_group4_chores.sql

-- What Barn keeps about a chore goes along to the copy. A chore that was taken to another barn leaves its price and rules behind, as before.
create or replace function horsegpt._event_copied(p_from uuid, p_to uuid, p_why text, p_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare d horsegpt.chore_details%rowtype;
begin
  select x.* into d from horsegpt.chore_details x join horsegpt.calendar_events e on e.id = x.event_id and e.barn_id = x.barn_id where x.event_id = p_from;
  if not found then return; end if;
  -- How often a priced chore comes up is part of its price (guard_priced_repeat), so a sooner next one needs money access too.
  if p_why = 'sooner' and d.charge_cents > 0 and not horsegpt.barn_can(d.barn_id, 'money') then
    raise exception 'HG_NOT_ALLOWED: this chore has a price, so only somebody with money access can book the next one sooner' using errcode = '42501';
  end if;
  -- Some horses are still to do: the whole price and the points came with the first Done.
  if p_why = 'rest' then d.client_user_id := null; d.charge_cents := null; d.points := 0; end if;
  insert into horsegpt.chore_details (barn_id, event_id, place_id, count_total, needs_photo, for_kids, points, for_title, client_user_id, animal_id, charge_cents, created_by)
  values (d.barn_id, p_to, d.place_id, d.count_total, d.needs_photo, d.for_kids, d.points, d.for_title,
    -- A client who left stays on a priced chore, so the save stops and says so; without a price the name just drops off.
    case when d.charge_cents > 0 or horsegpt._barn_access(d.client_user_id, d.barn_id, 'any') then d.client_user_id end,
    case when horsegpt.animal_in_barn(d.animal_id, d.barn_id) then d.animal_id end, d.charge_cents, d.created_by);
  -- Dates that were already billed go with the item that now holds them, so marking one done again doesn't bill it again.
  if p_why in ('one', 'from') then
    update horsegpt.barn_charges set from_id = p_to
     where from_id = p_from and from_kind = 'chore' and (on_date = p_at::date or (p_why = 'from' and on_date > p_at::date));
  end if;
end $$;

-- The one place a chore is billed: once for each date it was planned for.
create or replace function horsegpt._chore_bill(p_event uuid, p_at timestamptz)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.barn_charges (barn_id, client_user_id, animal_id, description, cents, on_date, from_kind, from_id, created_by)
  select e.barn_id, d.client_user_id, case when horsegpt.animal_in_barn(d.animal_id, e.barn_id) then d.animal_id end, left(e.title, 200), d.charge_cents, p_at::date, 'chore', e.id, (select auth.uid())
    from horsegpt.chore_details d join horsegpt.calendar_events e on e.id = d.event_id
   where d.event_id = p_event and e.barn_id is not null and d.client_user_id is not null and d.charge_cents > 0
     and not exists (select 1 from horsegpt.barn_charges c where c.from_id = p_event and c.on_date = p_at::date);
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
    delete from horsegpt.barn_charges c where c.from_id = new.event_id and c.from_kind = 'chore' and c.invoice_id is null
      and (c.on_date = new.occurs_at::date or exists (select 1 from horsegpt.calendar_events e where e.id = new.event_id and e.repeat_freq = 'none')
             and not exists (select 1 from horsegpt.barn_charges o where o.from_id = new.event_id and o.id <> c.id));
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

revoke all on function horsegpt._chore_bill(uuid, timestamptz), horsegpt.chore_date_done() from public, anon, authenticated;

-- Two people giving the same horse the same medicine: both records are kept, and everyone is told.
-- A dose saved without signal goes on the day it was given, is never saved twice, and never hides someone else's.
-- Adds one setting, one index and three functions, and replaces calendar_complete. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224182000_horsegpt_double_dose.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('double_dose_gap_percent', '50'::jsonb, false, false, 'Warn when the same medicine is given to the same horse again sooner than this share of the time between doses. 50 means a once a day medicine warns under 12 hours. 0 warns only when one planned dose is given twice.', 'integer', 0, 100, null, false, 'Double dose warning', 'Care', 'percent')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'today-reminders', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'medium'
  from horsegpt.system_settings s where s.key = 'double_dose_gap_percent'
on conflict (key) do nothing;

create index if not exists idx_care_records_doses on horsegpt.care_records (animal_id, occurred_on) where kind = 'medication_dose';

create or replace function horsegpt.double_dose_percent()
returns integer language sql stable security definer set search_path = '' as $$ select coalesce(horsegpt.setting_int('double_dose_gap_percent'), 50) $$;

-- When a dose was given: what the person typed if it is a real time in the last 2 weeks, else when it was saved.
create or replace function horsegpt.dose_given_at(p_details jsonb, p_saved timestamptz)
returns timestamptz language sql stable set search_path = '' as $$
  select case when pg_input_is_valid(coalesce(p_details ->> 'given_at', ''), 'timestamptz')
               and (p_details ->> 'given_at')::timestamptz between p_saved - interval '14 days' and p_saved + interval '1 day'
              then (p_details ->> 'given_at')::timestamptz else p_saved end
$$;

-- Doses given too close together, newest first, until someone says what happened. Shows only horses the caller can see.
create or replace function horsegpt.dose_doubles(p_animals uuid[])
returns table (record_id uuid, first_id uuid, animal_id uuid, drug text, first_by text, first_at timestamptz, second_by text, second_at timestamptz, first_user uuid, second_user uuid)
language sql stable set search_path = '' as $$
  with d as (
    select r.id, r.animal_id, r.calendar_event_id as event, coalesce(nullif(btrim(r.details ->> 'drug'), ''), mp.drug, r.title) as drug,
           horsegpt.dose_given_at(r.details, r.created_at) as at, r.details ->> 'given_by' as by_name, r.details ->> 'scheduled_for' as slot,
           make_interval(mins => coalesce(mp.every_hours, 24) * 60 * horsegpt.double_dose_percent() / 100) as gap,
           r.details ? 'dose_check' as checked, r.created_by
      from horsegpt.care_records r
      left join horsegpt.medication_plans mp on mp.calendar_event_id = r.calendar_event_id
     where r.kind = 'medication_dose' and r.animal_id = any (p_animals) and r.occurred_on >= current_date - 15
  )
  select distinct on (b.at, b.id) b.id, a.id, b.animal_id, b.drug, a.by_name, a.at, b.by_name, b.at, a.created_by, b.created_by
    from d b join d a on a.animal_id = b.animal_id and lower(a.drug) = lower(b.drug) and (a.at, a.id) < (b.at, b.id)
     and ((a.event = b.event and a.slot = b.slot) or b.at - a.at < b.gap)
   where not b.checked
   order by b.at desc, b.id, a.at desc
$$;
revoke all on function horsegpt.double_dose_percent(), horsegpt.dose_given_at(jsonb, timestamptz), horsegpt.dose_doubles(uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.double_dose_percent(), horsegpt.dose_given_at(jsonb, timestamptz), horsegpt.dose_doubles(uuid[]) to authenticated;

CREATE OR REPLACE FUNCTION horsegpt.calendar_complete(p_event uuid, p_occurs_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_action text DEFAULT 'done'::text, p_move_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_note text DEFAULT NULL::text, p_details jsonb DEFAULT '{}'::jsonb, p_client_ref uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_at timestamptz; v_rec uuid; v_next uuid;
        v_status text; v_next_start timestamptz; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
        v_is_dose boolean; v_given timestamptz; v_double jsonb; v_other uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_action not in ('done', 'skip', 'move', 'reopen') then
    raise exception 'HG_BAD_ACTION: done, skip, move or reopen' using errcode = '22023';
  end if;
  if p_client_ref is not null and exists (select 1 from horsegpt.calendar_occurrences o where o.client_ref = p_client_ref)
     or p_client_ref is not null and exists (select 1 from horsegpt.care_records r where r.client_ref = p_client_ref and r.calendar_event_id = p_event) then
    return jsonb_build_object('event_id', p_event, 'duplicate', true);
  end if;
  select * into e from horsegpt.calendar_events where id = p_event for update;
  if not found or not horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false) then
    raise exception 'HG_NOT_FOUND: no such calendar item' using errcode = '42501';
  end if;
  if not (v_me = any (e.assignees)
          or horsegpt._event_can(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, '{}', e.visibility, true)) then
    raise exception 'HG_NOT_ALLOWED: you can see this item but not change it' using errcode = '42501';
  end if;
  v_at := coalesce(p_occurs_at, e.starts_at);
  if not exists (select 1 from horsegpt._occurrences(e.starts_at, e.ends_at, e.tz, e.repeat_freq, e.repeat_interval,
                   e.repeat_byday, e.repeat_count, e.repeat_until, v_at, v_at + interval '1 second') o where o.occurs_at = v_at) then
    raise exception 'HG_NO_SUCH_DATE: this item does not fall on that date' using errcode = '22023';
  end if;
  if p_action = 'move' then
    if p_move_to is null then raise exception 'HG_MOVE_TO: pick the new date' using errcode = '22023'; end if;
    insert into horsegpt.calendar_occurrences (event_id, occurs_at, moved_to, note, client_ref)
    values (e.id, v_at, p_move_to, v_note, p_client_ref)
    on conflict (event_id, occurs_at) do update set moved_to = excluded.moved_to, note = coalesce(excluded.note, calendar_occurrences.note);
    update horsegpt.care_notifications set status = 'cancelled'
     where event_id = e.id and occurs_at = v_at and status in ('pending', 'due');
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'moved_to', p_move_to);
  end if;
  if p_action = 'reopen' then
    update horsegpt.calendar_occurrences set status = 'open', done_by = null, done_at = null where event_id = e.id and occurs_at = v_at;
    if e.repeat_freq = 'none' then
      update horsegpt.calendar_events set status = 'open', done_at = null, done_by = null where id = e.id;
    end if;
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', 'open');
  end if;
  v_status := case when p_action = 'done' then 'done' else 'skipped' end;
  v_is_dose := e.record_kind is not distinct from 'medication_dose' and e.animal_id is not null;
  -- A skip saved without signal never hides a dose someone else gave.
  if v_is_dose and v_status = 'skipped' and exists (select 1 from horsegpt.calendar_occurrences o where o.event_id = e.id and o.occurs_at = v_at and o.status = 'done') then
    return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', 'done', 'already_given', true);
  end if;
  -- A dose sent later from a phone goes on the day it was given, not the day it arrived.
  v_given := case when v_is_dose then least(horsegpt.dose_given_at(p_details, now()), now()) else now() end;
  if v_status = 'done' and e.record_kind is not null and e.animal_id is not null then
    insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, calendar_event_id, created_by, client_ref)
    values (e.animal_id, e.area_code, e.record_kind, (v_given at time zone e.tz)::date, e.title,
            coalesce(p_details, '{}'::jsonb) || jsonb_build_object('from_calendar', true, 'scheduled_for', v_at)
              || case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end,
            e.provider_id, e.id, v_me, p_client_ref)
    returning id into v_rec;
  end if;
  insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, note, done_by, done_at, record_id, client_ref)
  values (e.id, v_at, v_status, v_note, v_me, now(), v_rec, p_client_ref)
  -- The first person to give a dose stays on the calendar; the second one keeps a care record of their own.
  on conflict (event_id, occurs_at) do update
    set status = excluded.status, note = coalesce(excluded.note, calendar_occurrences.note), 
        done_by = case when v_is_dose and calendar_occurrences.status = 'done' then calendar_occurrences.done_by else excluded.done_by end,
        done_at = case when v_is_dose and calendar_occurrences.status = 'done' then calendar_occurrences.done_at else excluded.done_at end,
        record_id = case when v_is_dose and calendar_occurrences.status = 'done' then coalesce(calendar_occurrences.record_id, excluded.record_id)
                         else coalesce(excluded.record_id, calendar_occurrences.record_id) end;
  if e.repeat_freq = 'none' then
    update horsegpt.calendar_events set status = v_status, done_at = now(), done_by = v_me where id = e.id;
    if v_status = 'done' and e.repeat_after_done_days is not null then
      v_next_start := (((now() at time zone e.tz)::date + e.repeat_after_done_days) + (e.starts_at at time zone e.tz)::time)
                      at time zone e.tz;
      insert into horsegpt.calendar_events (created_by, barn_id, animal_id, area_code, kind, title, notes, starts_at, ends_at,
        all_day, tz, repeat_after_done_days, record_kind, assignees, visibility, provider_id, place_id, equipment_id,
        source_table, source_id)
      values (e.created_by, e.barn_id, e.animal_id, e.area_code, e.kind, e.title, e.notes, v_next_start,
              v_next_start + (e.ends_at - e.starts_at), e.all_day, e.tz, e.repeat_after_done_days, e.record_kind,
              e.assignees, e.visibility, e.provider_id, e.place_id, e.equipment_id, 'calendar_events', e.id)
      returning id into v_next;
      insert into horsegpt.event_reminders (event_id, user_id, minutes_before, channel)
      select v_next, r.user_id, r.minutes_before, r.channel from horsegpt.event_reminders r where r.event_id = e.id;
      if v_rec is not null then
        update horsegpt.care_records set next_due_on = (v_next_start at time zone e.tz)::date where id = v_rec;
      end if;
    end if;
  end if;
  update horsegpt.care_notifications set status = 'cancelled'
   where event_id = e.id and occurs_at = v_at and status in ('pending', 'due');
  if v_is_dose and v_rec is not null then
    select to_jsonb(d), case when d.first_id = v_rec then d.second_user else d.first_user end into v_double, v_other
      from horsegpt.dose_doubles(array[e.animal_id]) d where v_rec in (d.first_id, d.record_id) order by d.second_at desc limit 1;
    if v_double is not null then
      perform horsegpt.notify(u.id, 'safety', 'double_dose',
                'Two doses of ' || (v_double ->> 'drug') || ' logged for ' || coalesce(nullif(a.barn_name, ''), a.name, 'a horse'),
                'Check with each other whether it was given twice. If it was, call your vet.', '/health/medicine', v_me, 'care_record', v_rec)
        from horsegpt.animals a
        cross join lateral (select distinct x.id from unnest(array[a.owner_id, v_other]) x (id)
                             where x.id is not null and x.id <> v_me
                               and horsegpt._event_can(x.id, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility, false)) u
       where a.id = e.animal_id;
    end if;
  end if;
  return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', v_status, 'record_id', v_rec, 'next_event_id', v_next, 'double', v_double);
end $function$;

-- Undo of 20261224182000_horsegpt_double_dose.sql. Undo this branch's code first. Every dose record stays; only the warning goes away.
CREATE OR REPLACE FUNCTION horsegpt.calendar_complete(p_event uuid, p_occurs_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_action text DEFAULT 'done'::text, p_move_to timestamp with time zone DEFAULT NULL::timestamp with time zone, p_note text DEFAULT NULL::text, p_details jsonb DEFAULT '{}'::jsonb, p_client_ref uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_at timestamptz; v_rec uuid; v_next uuid;
        v_status text; v_next_start timestamptz; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_action not in ('done', 'skip', 'move', 'reopen') then
    raise exception 'HG_BAD_ACTION: done, skip, move or reopen' using errcode = '22023';
  end if;
  if p_client_ref is not null and exists (select 1 from horsegpt.calendar_occurrences o where o.client_ref = p_client_ref) then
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
  if v_status = 'done' and e.record_kind is not null and e.animal_id is not null then
    insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details, provider_id, calendar_event_id, created_by)
    values (e.animal_id, e.area_code, e.record_kind, (now() at time zone e.tz)::date, e.title,
            coalesce(p_details, '{}'::jsonb) || jsonb_build_object('from_calendar', true, 'scheduled_for', v_at)
              || case when v_note is null then '{}'::jsonb else jsonb_build_object('note', v_note) end,
            e.provider_id, e.id, v_me)
    returning id into v_rec;
  end if;
  insert into horsegpt.calendar_occurrences (event_id, occurs_at, status, note, done_by, done_at, record_id, client_ref)
  values (e.id, v_at, v_status, v_note, v_me, now(), v_rec, p_client_ref)
  on conflict (event_id, occurs_at) do update
    set status = excluded.status, note = coalesce(excluded.note, calendar_occurrences.note), done_by = excluded.done_by,
        done_at = excluded.done_at, record_id = coalesce(excluded.record_id, calendar_occurrences.record_id);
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
  return jsonb_build_object('event_id', e.id, 'occurs_at', v_at, 'status', v_status, 'record_id', v_rec, 'next_event_id', v_next);
end $function$;
drop function if exists horsegpt.dose_doubles(uuid[]);
drop function if exists horsegpt.dose_given_at(jsonb, timestamptz);
drop function if exists horsegpt.double_dose_percent();
drop index if exists horsegpt.idx_care_records_doses;
delete from horsegpt.setting_definitions where key = 'double_dose_gap_percent';
delete from horsegpt.system_settings where key = 'double_dose_gap_percent';

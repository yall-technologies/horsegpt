-- Undoes 20261226200100. Done works as before: one horse's record, no Undo of what it wrote. Items changed or split keep their new form.
CREATE OR REPLACE FUNCTION "horsegpt"."calendar_complete"("p_event" "uuid", "p_occurs_at" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_action" "text" DEFAULT 'done'::"text", "p_move_to" timestamp with time zone DEFAULT NULL::timestamp with time zone, "p_note" "text" DEFAULT NULL::"text", "p_details" "jsonb" DEFAULT '{}'::"jsonb", "p_client_ref" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_me uuid := (select auth.uid()); e horsegpt.calendar_events%rowtype; v_at timestamptz; v_rec uuid; v_next uuid;
        v_status text; v_next_start timestamptz; v_note text := nullif(left(btrim(coalesce(p_note, '')), 1000), ''); v_keep boolean := false;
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
  if not (horsegpt._still_assigned(v_me, e.created_by, e.barn_id, e.animal_id, e.area_code, e.assignees, e.visibility)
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
    -- A record goes on a horse only for someone who may change it, or for a helper doing a date given by someone who may.
    v_keep := horsegpt._horse_can(v_me, e.animal_id, e.area_code, true)
      or (e.visibility = 'shared' and v_me <> e.created_by and horsegpt._horse_can(e.created_by, e.animal_id, e.area_code, true));
    if not v_keep and e.visibility = 'shared' then
      raise exception 'HG_NOT_ALLOWED: you can see this item but not change it' using errcode = '42501';
    end if;
  end if;
  if v_keep then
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
end $$;
CREATE OR REPLACE FUNCTION "horsegpt"."_calendar_range_core"("p_from" timestamp with time zone, "p_to" timestamp with time zone, "p_barn" "uuid" DEFAULT NULL::"uuid", "p_animals" "uuid"[] DEFAULT NULL::"uuid"[], "p_areas" "text"[] DEFAULT NULL::"text"[]) RETURNS TABLE("event_id" "uuid", "occurs_at" timestamp with time zone, "ends_at" timestamp with time zone, "original_at" timestamp with time zone, "occurrence_no" integer, "title" "text", "kind" "text", "area_code" "text", "animal_id" "uuid", "barn_id" "uuid", "status" "text", "all_day" boolean, "repeat_freq" "text", "assignees" "uuid"[], "record_kind" "text", "notes" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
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
      and (p_animals is null or e.animal_id = any (p_animals))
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
  where co.moved_to is null or (co.moved_to >= p_from and co.moved_to < p_to)
  ;
end $$;
drop function if exists horsegpt.calendar_item(uuid, timestamptz);
drop function if exists horsegpt.calendar_save(uuid, timestamptz, text, jsonb);
drop function if exists horsegpt.calendar_catch_up(uuid, timestamptz);
drop function if exists horsegpt._alerts_stop(uuid, timestamptz, timestamptz);
drop function if exists horsegpt._event_copy(uuid, timestamptz, uuid[], text, timestamptz);
drop function if exists horsegpt._event_copied(uuid, uuid, text, timestamptz);
drop function if exists horsegpt._event_still(uuid, uuid, uuid, uuid, text, uuid[], text);
drop function if exists horsegpt._planned_date(uuid, timestamptz);
drop function if exists horsegpt._replaced_by(uuid, timestamptz);
drop function if exists horsegpt._event_horses(uuid);
drop function if exists horsegpt._usual_next(text, date);
drop function if exists horsegpt._record_kind_for(text, text);
alter table horsegpt.calendar_occurrences drop column if exists replaced_by;
alter table horsegpt.event_reminders drop column if exists until_done;

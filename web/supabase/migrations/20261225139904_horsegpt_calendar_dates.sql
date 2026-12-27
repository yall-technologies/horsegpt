-- 1. A calendar date is a real one: between the years 1000 and 3000, never "infinity". The reminder timer runs over everyone's
--    dates at once, so it also passes over any date that isn't.
-- 2. A date names a horse the member can see, and Done adds a care record only for someone who may change that horse, or for
--    a helper still on the barn or horse doing a date that such a person gave them.
-- Changes no saved row. Undo: web/supabase/undo/UNDO_20261225139904_horsegpt_calendar_dates.sql
create or replace function horsegpt.real_date(p timestamptz)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (p >= '1000-01-01 00:00+00'::timestamptz and p < '3000-01-01 00:00+00'::timestamptz);
$$;
create or replace function horsegpt.real_day(p date)
returns boolean language sql immutable set search_path = '' as $$
  select p is null or (p >= '1000-01-01'::date and p < '3000-01-01'::date);
$$;
revoke all on function horsegpt.real_date(timestamptz), horsegpt.real_day(date) from public, anon;
grant execute on function horsegpt.real_date(timestamptz), horsegpt.real_day(date) to authenticated, service_role;
alter table horsegpt.calendar_events add constraint calendar_events_real_dates
  check (horsegpt.real_date(starts_at) and horsegpt.real_date(ends_at) and horsegpt.real_day(repeat_until));
alter table horsegpt.calendar_occurrences add constraint calendar_occurrences_real_dates
  check (horsegpt.real_date(occurs_at) and horsegpt.real_date(moved_to));

-- As it was, but it looks at the dates first: one that isn't a real one falls on no day.
CREATE OR REPLACE FUNCTION "horsegpt"."_occurrences"("p_start" timestamp with time zone, "p_end" timestamp with time zone, "p_tz" "text", "p_freq" "text", "p_interval" integer, "p_byday" smallint[], "p_count" integer, "p_until" "date", "p_from" timestamp with time zone, "p_to" timestamp with time zone) RETURNS TABLE("occurs_at" timestamp with time zone, "occurs_end" timestamp with time zone, "idx" integer)
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
declare
  v_tz text := coalesce(nullif(p_tz, ''), 'UTC');
  v_dur interval;
  v_loc timestamp;
  v_iv int := greatest(coalesce(p_interval, 1), 1);
  v_lim timestamptz := p_to;
  v_step bigint; v_k int; v_t timestamptz; v_days int[]; v_ws date; v_c0 int; v_d int; v_n int; v_i int; v_nb int;
  v_guard int := 0;
begin
  if p_start is null or p_from is null or p_to is null or p_from >= p_to then return; end if;
  if not (horsegpt.real_date(p_start) and horsegpt.real_date(p_end) and horsegpt.real_day(p_until)) then return; end if;
  v_dur := coalesce(p_end - p_start, interval '0');
  begin
    v_loc := p_start at time zone v_tz;
  exception when others then
    v_tz := 'UTC'; v_loc := p_start at time zone 'UTC';
  end;
  if p_until is not null then v_lim := least(v_lim, (p_until + 1)::timestamp at time zone v_tz); end if;
  if coalesce(p_freq, 'none') = 'none' then
    if p_start < p_to and p_start + v_dur >= p_from then
      occurs_at := p_start; occurs_end := p_start + v_dur; idx := 1; return next;
    end if;
    return;
  end if;
  if p_freq in ('hourly', 'daily') or (p_freq = 'weekly' and coalesce(cardinality(p_byday), 0) = 0) then
    v_step := case p_freq when 'hourly' then v_iv * 3600 when 'daily' then v_iv * 86400 else v_iv * 7 * 86400 end;
    v_k := greatest(0, floor(extract(epoch from (p_from - v_dur - p_start)) / v_step)::int - 1);
    loop
      exit when p_count is not null and v_k >= p_count;
      if p_freq = 'hourly' then
        v_t := p_start + make_interval(secs => v_k::double precision * v_step);
      else
        v_t := (v_loc + make_interval(days => (v_k * (v_step / 86400))::int)) at time zone v_tz;
      end if;
      exit when v_t >= v_lim;
      if v_t + v_dur >= p_from then
        occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_k + 1; return next;
      end if;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 5000;
    end loop;
  elsif p_freq = 'weekly' then
    select array_agg(distinct d::int order by d::int) into v_days from unnest(p_byday) d;
    v_nb := cardinality(v_days);
    v_ws := v_loc::date - extract(dow from v_loc)::int;
    select count(*) into v_c0 from unnest(v_days) d where v_ws + d >= v_loc::date;
    v_k := greatest(0, floor(extract(epoch from (p_from - v_dur - p_start)) / (v_iv * 7 * 86400.0))::int - 1);
    <<weeks>>
    loop
      v_n := 0;
      foreach v_d in array v_days loop
        continue when v_k = 0 and v_ws + v_d < v_loc::date;
        v_n := v_n + 1;
        v_i := case when v_k = 0 then v_n else v_c0 + (v_k - 1) * v_nb + v_n end;
        exit weeks when p_count is not null and v_i > p_count;
        v_t := ((v_ws + v_k * 7 * v_iv + v_d) + v_loc::time) at time zone v_tz;
        exit weeks when v_t >= v_lim;
        if v_t + v_dur >= p_from then
          occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_i; return next;
        end if;
      end loop;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 3000;
    end loop;
  else
    v_k := 0;
    loop
      exit when p_count is not null and v_k >= p_count;
      v_t := (v_loc + case when p_freq = 'monthly' then make_interval(months => v_k * v_iv)
                           else make_interval(years => v_k * v_iv) end) at time zone v_tz;
      exit when v_t >= v_lim;
      if v_t + v_dur >= p_from then
        occurs_at := v_t; occurs_end := v_t + v_dur; idx := v_k + 1; return next;
      end if;
      v_k := v_k + 1; v_guard := v_guard + 1;
      exit when v_guard > 3000;
    end loop;
  end if;
end $$;

-- Runs as the person saving, so the horses' own read rule decides.
create or replace function horsegpt.calendar_horse_seen()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.animal_id is not null and (tg_op = 'INSERT' or new.animal_id is distinct from old.animal_id)
     and not exists (select 1 from horsegpt.animals a where a.id = new.animal_id) then
    raise exception 'HG_NOT_FOUND: no such horse' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.calendar_horse_seen() from public, anon;
create trigger calendar_events_horse_seen before insert or update of animal_id on horsegpt.calendar_events
  for each row execute function horsegpt.calendar_horse_seen();

-- Assigned, and still on the barn or horse: the same test check_assignees makes when the date is saved.
create or replace function horsegpt._still_assigned(p_user uuid, p_created_by uuid, p_barn uuid, p_animal uuid, p_area text, p_assignees uuid[], p_visibility text)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_user = any (coalesce(p_assignees, '{}'))
     and (horsegpt._event_can(p_user, p_created_by, p_barn, p_animal, p_area, '{}', p_visibility, false)
          or (p_barn is not null and p_visibility = 'shared' and horsegpt._barn_access(p_user, p_barn, 'any')));
$$;
revoke all on function horsegpt._still_assigned(uuid, uuid, uuid, uuid, text, uuid[], text) from public, anon, authenticated;
grant execute on function horsegpt._still_assigned(uuid, uuid, uuid, uuid, text, uuid[], text) to service_role;

-- As it was, but for who may finish a date and when a care record is written.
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

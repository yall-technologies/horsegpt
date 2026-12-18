-- Speed round 4 (load test Dec 16): calendar_range was 18% of database time. Row security on calendar_events and
-- calendar_occurrences was checked again inside every sub-step. The event/occurrence work now runs once in
-- _calendar_range_core (security definer, filtered with the same _event_can test as the calendar_events_select
-- policy; occurrences only for those events). Area and horse names stay under the member's row security in the
-- calendar_range wrapper, so answers are unchanged. Undo: web/supabase/undo/UNDO_20261217330000_horsegpt_calendar_range_fast.sql
begin;
CREATE OR REPLACE FUNCTION horsegpt._calendar_range_core(p_from timestamp with time zone, p_to timestamp with time zone, p_barn uuid DEFAULT NULL::uuid, p_animals uuid[] DEFAULT NULL::uuid[], p_areas text[] DEFAULT NULL::text[])
 RETURNS TABLE(event_id uuid, occurs_at timestamp with time zone, ends_at timestamp with time zone, original_at timestamp with time zone, occurrence_no integer, title text, kind text, area_code text, animal_id uuid, barn_id uuid, status text, all_day boolean, repeat_freq text, assignees uuid[], record_kind text, notes text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
end $function$;
revoke all on function horsegpt._calendar_range_core(timestamptz, timestamptz, uuid, uuid[], text[]) from public, anon;
grant execute on function horsegpt._calendar_range_core(timestamptz, timestamptz, uuid, uuid[], text[]) to authenticated, service_role;
CREATE OR REPLACE FUNCTION horsegpt.calendar_range(p_from timestamp with time zone, p_to timestamp with time zone, p_barn uuid DEFAULT NULL::uuid, p_animals uuid[] DEFAULT NULL::uuid[], p_areas text[] DEFAULT NULL::text[])
 RETURNS TABLE(event_id uuid, occurs_at timestamp with time zone, ends_at timestamp with time zone, original_at timestamp with time zone, occurrence_no integer, title text, kind text, area_code text, area_name text, area_icon text, area_color text, animal_id uuid, animal_name text, barn_id uuid, status text, all_day boolean, repeat_freq text, assignees uuid[], record_kind text, notes text)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  -- Area and horse names still go through the member's own row security (same answers as before).
  return query
  select c.event_id, c.occurs_at, c.ends_at, c.original_at, c.occurrence_no, c.title, c.kind, c.area_code,
         ma.name, ma.icon, ma.color, c.animal_id,
         (select coalesce(a.barn_name, a.name) from horsegpt.animals a where a.id = c.animal_id), c.barn_id,
         c.status, c.all_day, c.repeat_freq, c.assignees, c.record_kind, c.notes
  from horsegpt._calendar_range_core(p_from, p_to, p_barn, p_animals, p_areas) c
  join horsegpt.management_areas ma on ma.code = c.area_code
  order by 2, c.title;
end $function$;
commit;

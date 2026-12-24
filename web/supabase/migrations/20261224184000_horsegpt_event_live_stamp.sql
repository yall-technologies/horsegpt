-- A short mark for one event, in two halves joined by a dot, that a phone watching a show asks for every 30 seconds.
-- First half: the page (event, classes, my own entries). Second half: the live board (arena, office updates, results, order of go).
-- The phone re-reads only the half that changed, instead of reloading the whole event every time.
-- Reads only. A person who can't open the event gets nothing.
create function horsegpt.event_live_stamp(p_event uuid)
returns text language sql stable security definer set search_path to '' as $function$
  select case when horsegpt.can_view_event(p_event) then
    md5(concat_ws('|',
      (select concat_ws(',', e.name, e.status, e.starts_on, e.ends_on, e.entries_open_at, e.entries_close_at) from horsegpt.events e where e.id = p_event),
      (select string_agg(concat_ws(',', c.id, c.name, c.status, c.show_on_horsegpt, c.revoked_at), ';' order by c.id) from horsegpt.classes c where c.event_id = p_event),
      (select concat_ws(',', count(*), max(n.updated_at)) from horsegpt.entries n where n.event_id = p_event and n.entrant_id = (select auth.uid()))))
    || '.' ||
    md5(concat_ws('|',
      (select concat_ws(',', e.arena_status, e.arena_note, e.arena_status_at) from horsegpt.events e where e.id = p_event),
      (select concat_ws(',', count(*), max(u.created_at)) from horsegpt.event_updates u where u.event_id = p_event),
      (select concat_ws(',', count(*), max(r.updated_at)) from horsegpt.results r where r.event_id = p_event),
      (select concat_ws(',', count(*), max(n.updated_at)) from horsegpt.entries n where n.event_id = p_event and n.draw_position is not null)))
  end;
$function$;
revoke all on function horsegpt.event_live_stamp(uuid) from public, anon;
grant execute on function horsegpt.event_live_stamp(uuid) to authenticated, service_role;

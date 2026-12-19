-- Show gate Coggins check (feature #167): the event's office and gate staff see whether each entered horse has a
-- Coggins on file and until when, so they can check papers when they scan the rider's entry QR. Staff can't read
-- the entrants' care records directly (row security), so this one door returns only: entry id, test date, good-until
-- date and result word, for horses entered in THAT event, and only to people who can staff that event.
-- Undo: web/supabase/undo/UNDO_20261217290000_horsegpt_gate_coggins.sql
create or replace function horsegpt.gate_coggins(p_event uuid)
returns table (entry_id uuid, tested_on date, expires_on date, result text)
language sql stable security definer set search_path = '' as $$
  select en.id,
         c.occurred_on,
         coalesce(c.expires_on, c.next_due_on, (c.occurred_on + interval '12 months')::date),
         nullif(left(coalesce(c.details->>'result', ''), 20), '')
  from horsegpt.entries en
  cross join lateral (
    select r.occurred_on, r.expires_on, r.next_due_on, r.details
    from horsegpt.care_records r
    where r.animal_id = en.animal_id and r.kind = 'coggins'
    order by r.occurred_on desc, r.created_at desc
    limit 1
  ) c
  where en.event_id = p_event and en.animal_id is not null
    and en.status not in ('scratched', 'cancelled')
    and horsegpt.can_staff_event(p_event)
$$;
revoke all on function horsegpt.gate_coggins(uuid) from public, anon;
grant execute on function horsegpt.gate_coggins(uuid) to authenticated;
comment on function horsegpt.gate_coggins(uuid) is 'Gate Coggins check: latest Coggins per live entry of one event, event staff only (#167).';

-- Wave 3: the show office sees every horse's name on its own draw (announcer sheet, print draw).
-- Before: a horse whose page is private showed as "Horse" even to the event's staff.
-- Members and the public keep the old rule (name shown only when they can see the horse).
-- Undo: re-run this function with the condition back to
--   "when en.animal_id is null or horsegpt.can_view_animal(en.animal_id)".
create or replace function horsegpt.event_draw_list(p_class uuid)
 returns table(draw_position integer, ride_at timestamp with time zone, drag_before boolean, back_number text, rider_name text, horse_name text, entry_status text)
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
#variable_conflict use_column
declare c horsegpt.classes%rowtype; staff boolean;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_view_event(c.event_id)
     or (c.status not in ('drawn', 'running', 'results_in', 'final') and not horsegpt.can_staff_event(c.event_id)) then
    raise exception 'HG_NOT_DRAWN: no draw to show' using errcode = '22023';
  end if;
  staff := horsegpt.can_staff_event(c.event_id);
  return query
    select en.draw_position, en.ride_at, en.drag_before, en.back_number,
           case when horsegpt.rider_visible(en.rider_profile_id) and not horsegpt.is_suppressed('rider_name', en.rider_name)
                then coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)) else 'Rider' end,
           case when en.animal_id is null or staff or horsegpt.can_view_animal(en.animal_id)
                then coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)) else 'Horse' end,
           en.status
    from horsegpt.entries en
    where en.class_id = p_class and en.status not in ('scratched', 'cancelled') and en.draw_position is not null
    order by en.draw_position;
end $function$;

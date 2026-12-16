-- Undo: the extra-horse list only. calendar_events.animal_id (the lead horse) is untouched, so single-horse items keep working.
drop table if exists horsegpt.calendar_event_animals;

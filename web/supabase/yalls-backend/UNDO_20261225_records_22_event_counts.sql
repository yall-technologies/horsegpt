-- Undo of 20261225_records_22_event_counts.sql. The site then counts an event's runs from its lines, as it did before.
begin;
drop function public.horsegpt_event_counts(text, text, text);
commit;

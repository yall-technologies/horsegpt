-- Undo for 20261226169992_horsegpt_facts_and_draws_together: takes away only what it added. The older functions it calls were never changed. Put the app's code from before it back first.
begin;
drop function if exists horsegpt.event_draw_times(uuid[]);
drop function if exists horsegpt.svc_facts_record(jsonb, boolean);
commit;

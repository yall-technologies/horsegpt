-- Undo for 20261219119000_horsegpt_messages_scheduled.sql (Messages W18). Removes the functions, switches and the
-- settings row, and puts dm_can_message back to its M2 body. The status column and any scheduled or reminder rows stay (unused).
drop function if exists horsegpt.dm_reminders_run(integer);
drop function if exists horsegpt.dm_scheduled_run(integer);
drop function if exists horsegpt.dm_send_as(uuid, uuid, text, jsonb);
-- dm_can_message back to its M2 body, then the named-sender rule goes.
create or replace function horsegpt.dm_can_message(p_other uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select case
    when not horsegpt.is_member() then 'signed_out'
    when p_other = (select auth.uid()) then 'self'
    when not horsegpt.account_active(p_other) then 'unavailable'
    when horsegpt.blocked_either(p_other) then 'unavailable'
    when horsegpt.dm_is_minor(p_other) <> horsegpt.dm_is_minor((select auth.uid()))
         and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
         and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'youth_rule'
    when horsegpt.dm_messages_off(p_other) and not horsegpt.dm_is_linked_parent((select auth.uid()), p_other)
      then 'messages_off'
    when horsegpt.dm_messages_off((select auth.uid())) and not horsegpt.dm_is_linked_parent(p_other, (select auth.uid()))
      then 'messages_off'
    else 'ok' end;
$$;
drop function if exists horsegpt.dm_can_message_between(uuid, uuid);
drop function if exists horsegpt.dm_reminder_done(uuid);
drop function if exists horsegpt.dm_reminders_mine();
drop function if exists horsegpt.dm_remind(uuid, integer);
drop function if exists horsegpt.dm_schedule_cancel(uuid);
drop function if exists horsegpt.dm_scheduled_mine(uuid);
drop function if exists horsegpt.dm_schedule(uuid, text, timestamptz, text);
delete from horsegpt.feature_switches where key in ('messages_reminders_on', 'messages_scheduled_on');
delete from horsegpt.system_settings where key = 'messages_scheduled_max_days';

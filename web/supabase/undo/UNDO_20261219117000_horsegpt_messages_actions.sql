-- Undo for 20261219117000_horsegpt_messages_actions.sql (Messages M8).
-- Removes the new functions, switches and settings rows. New columns and tables stay (unused); removing them waits
-- for Kinnon's go.
drop function if exists horsegpt.dm_thread_messages(uuid, timestamptz, integer, uuid);
drop function if exists horsegpt.dm_send_v2(uuid, text, jsonb, jsonb, uuid, uuid, text, boolean);
drop function if exists horsegpt.dm_saved_list(timestamptz);
drop function if exists horsegpt.dm_save(uuid, boolean);
drop function if exists horsegpt.dm_pins(uuid);
drop function if exists horsegpt.dm_pin(uuid, boolean);
drop function if exists horsegpt.dm_react(uuid, text, boolean);
drop function if exists horsegpt.guardian_teen_dm_message_history(uuid, uuid);
drop function if exists horsegpt.dm_message_history(uuid);
drop function if exists horsegpt.dm_edit(uuid, text);
drop function if exists horsegpt.dm_message_ok(uuid);
delete from horsegpt.feature_switches where key in
  ('messages_edit_on', 'messages_reactions_on', 'messages_pins_on', 'messages_saved_on', 'messages_rich_text_on');
delete from horsegpt.system_settings where key in ('messages_edit_minutes', 'messages_pins_per_chat');

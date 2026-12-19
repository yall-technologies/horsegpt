-- Undo for 20261219121000_horsegpt_messages_chat_objects.sql (Messages M9 / W20). Removes the functions, switches and
-- settings row. The poll, checklist and event-card tables stay (unused); their messages stay as plain text.
drop function if exists horsegpt.dm_objects_for(uuid[]);
drop function if exists horsegpt.dm_event_share(uuid, uuid, text, uuid);
drop function if exists horsegpt.dm_checklist_tick(uuid, boolean);
drop function if exists horsegpt.dm_checklist_add(uuid, text);
drop function if exists horsegpt.dm_checklist_create(uuid, text, text[], uuid);
drop function if exists horsegpt.dm_poll_close(uuid);
drop function if exists horsegpt.dm_poll_vote(uuid, uuid[]);
drop function if exists horsegpt.dm_poll_create(uuid, text, text[], boolean, uuid);
drop function if exists horsegpt.dm_clean_labels(text[]);
delete from horsegpt.feature_switches where key in ('messages_polls_on', 'messages_checklists_on', 'messages_events_in_chat_on');
delete from horsegpt.system_settings where key = 'messages_poll_options_max';

-- Undo for 20261219129000_horsegpt_messages_buttons.sql (Messages W30). Removes the two functions and the switch.
-- The button and money reference tables stay (unused).
drop function if exists horsegpt.dm_buttons_for(uuid[]);
drop function if exists horsegpt.dm_send_buttons(uuid, text, jsonb, jsonb, uuid);
delete from horsegpt.feature_switches where key = 'messages_buttons_on';

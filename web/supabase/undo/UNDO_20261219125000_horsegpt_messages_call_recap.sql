-- Undo for 20261219125000_horsegpt_messages_call_recap.sql (Messages W26). Removes the recap functions, the switch and
-- the prompt row. The recap and line tables stay (unused).
drop function if exists horsegpt.call_recap_get(uuid);
drop function if exists horsegpt.call_recap_save(uuid, text, jsonb);
drop function if exists horsegpt.call_recap_text(uuid);
drop function if exists horsegpt.call_recap_add(uuid, text);
drop function if exists horsegpt.call_recap_status(uuid);
drop function if exists horsegpt.call_recap_consent(uuid, boolean);
drop function if exists horsegpt.call_was_on(uuid);
drop function if exists horsegpt.call_recap_ready(uuid);
delete from horsegpt.feature_switches where key = 'messages_call_recap_on';
delete from horsegpt.prompts where key = 'messages.call_recap';

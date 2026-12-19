-- Undo for 20261219120000_horsegpt_messages_translate.sql (Messages W19). Removes the functions, switches, settings row
-- and the prompt rows it added. The auto_translate column stays (unused).
drop function if exists horsegpt.dm_auto_translate(uuid);
drop function if exists horsegpt.dm_auto_translate_set(uuid, text);
drop function if exists horsegpt.dm_message_texts(uuid[]);
delete from horsegpt.prompts where key = 'messages.translate';
delete from horsegpt.feature_switches where key in ('messages_translate_on', 'messages_auto_translate_on');
delete from horsegpt.system_settings where key = 'messages_translate_languages';

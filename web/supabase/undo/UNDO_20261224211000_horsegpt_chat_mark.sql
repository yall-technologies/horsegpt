-- Undo of 20261224211000_horsegpt_chat_mark.sql. Undo this branch's code first: open chats call this function.
drop function if exists horsegpt.chat_mark(uuid);
delete from horsegpt.setting_definitions where key = 'chat_check_seconds';
delete from horsegpt.system_settings where key = 'chat_check_seconds';

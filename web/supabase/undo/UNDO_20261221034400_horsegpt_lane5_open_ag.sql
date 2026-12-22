-- Undo Lane 5 Open Ag.
drop function if exists horsegpt.api_chat_stop_check(uuid, uuid);
drop function if exists horsegpt.api_chat_stop_clear(uuid, uuid);
drop function if exists horsegpt.api_chat_add_message(uuid, uuid, text, text, jsonb, jsonb, text);
drop function if exists horsegpt.api_chat_messages(uuid, uuid);
drop function if exists horsegpt.api_chat_new(uuid, text);
drop function if exists horsegpt.api_chat_quota(uuid);
drop function if exists horsegpt.api_as_owner(uuid);
drop table if exists horsegpt.public_api_messages;
drop table if exists horsegpt.public_api_conversations;
drop table if exists horsegpt.public_api_meter;
drop table if exists horsegpt.public_api_keys;
drop table if exists horsegpt.answer_reward_credits;
drop table if exists horsegpt.open_ag_web_finds;
drop table if exists horsegpt.open_ag_circles;
drop table if exists horsegpt.open_ag_tools;

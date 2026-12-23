-- Undo for 20261223073000_horsegpt_admin_ai_chats.sql. Audit log rows already written stay (the log is append-only).
drop function if exists horsegpt.admin_ai_chat_open(uuid);
drop function if exists horsegpt.admin_ai_chats(boolean, integer);

-- Undo Lane 5 AI specialists.
drop function if exists horsegpt.ai_save_specialist(text, text, text, text[], integer, boolean, text);
drop function if exists horsegpt.ai_set_tool_enabled(text, boolean, text);
drop function if exists horsegpt.ai_tool_enabled(text);
drop table if exists horsegpt.agent_action_undo;
drop table if exists horsegpt.ai_runtime_settings;
drop table if exists horsegpt.ai_tool_registry;
drop table if exists horsegpt.ai_specialists;

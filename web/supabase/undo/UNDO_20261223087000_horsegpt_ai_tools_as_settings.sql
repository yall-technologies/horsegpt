-- Undo of 20261223087000_horsegpt_ai_tools_as_settings.sql. Put the older web version back first: the new one reads these columns.
drop index if exists horsegpt.known_facts_subject_trgm;
delete from horsegpt.setting_definitions where key in ('ai_platform_first_key', 'ai_emergency_words');
delete from horsegpt.system_settings where key in ('ai_platform_first_key', 'ai_emergency_words');
drop function if exists horsegpt.ai_save_tool(text, boolean, text[], text[], text[], text);
alter table horsegpt.ai_tool_registry
  drop column if exists always_on, drop column if exists ai_tools, drop column if exists words, drop column if exists pages;
notify pgrst, 'reload schema';

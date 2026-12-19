-- Undo for 20261219080200_horsegpt_chat_settings_countries_prompts.sql. Removes only what that file added:
-- the 14 chat and web-search settings, the phone country table and its admin function, and the prompt versions it
-- seeded (rows with its exact notes and no later edits). Prompts an admin published afterwards stay.
begin;
delete from horsegpt.system_settings where key in (
  'chat_max_steps', 'chat_history_messages', 'chat_deep_over_chars', 'chat_question_max_chars',
  'web_search_max_queries', 'web_search_max_results', 'web_search_page_wait_seconds', 'web_search_wait_seconds',
  'web_fresh_news_days', 'web_fresh_standings_days', 'web_fresh_results_days', 'web_fresh_rulebook_days',
  'web_fresh_reference_days', 'web_fresh_other_days');
drop function if exists horsegpt.admin_set_phone_country(text, text, text, int, int, boolean, int, text);
drop table if exists horsegpt.phone_countries;
delete from horsegpt.prompts p
 where p.key in ('chat.system', 'chat.lang_es', 'chat.shortcuts', 'chat.agent', 'wiki.extract_facts')
   and p.created_by is null
   and p.notes in (
     'Main chat instructions. {{today}} and {{shortcuts}} are filled in by the app.',
     'Added after chat.system when the member reads Spanish.',
     'Event and program shortcut tools; fills {{shortcuts}} in chat.system.',
     'Do-it-for-me rules. {{agent_actions}} and {{never}} come from the action list in code.',
     'Pulls facts from web pages into the horse wiki. {{subject_kinds}} and {{fact_classes}} come from code.');
commit;

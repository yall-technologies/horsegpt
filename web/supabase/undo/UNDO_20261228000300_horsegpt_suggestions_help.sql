-- Undo of 20261228000300_horsegpt_suggestions_help.sql. Undo the code first: the help page reads the articles from the table.
-- Suggestions and votes stay. Staff answers go with their table (the audit log keeps them). Articles stay, nothing else reads them.
drop trigger if exists area_suggestions_limit on horsegpt.area_suggestions;
drop function if exists horsegpt.admin_help_save(uuid, jsonb, text);
drop function if exists horsegpt.help_list();
drop function if exists horsegpt.admin_suggestion_answer(uuid, text, text, text, uuid, text);
drop function if exists horsegpt.suggestion_board(text, text, boolean, integer);
drop function if exists horsegpt.suggestion_limit();
alter table horsegpt.help_articles drop column if exists search_words;
delete from core.node_sources where home_table = 'suggestion_answers';
drop table if exists horsegpt.suggestion_answers;
delete from horsegpt.setting_definitions where key = 'suggestions_per_day';
delete from horsegpt.system_settings where key = 'suggestions_per_day';

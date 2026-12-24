-- Undo of 20261224174000_horsegpt_empty_searches.sql. Run the code of this branch's undo first: the screens call these functions.
-- The list itself is dropped with its table. It holds words and counts only, no names, phones or emails of members.
drop function if exists horsegpt.empty_search_note(text, text);
drop function if exists horsegpt.admin_empty_searches(integer, integer);
drop function if exists horsegpt.admin_empty_search_close(text, text, text, text);
delete from core.node_sources where home_table = 'empty_searches';
drop table if exists horsegpt.empty_searches;
delete from horsegpt.setting_definitions where key = 'empty_search_member_max';
delete from horsegpt.system_settings where key = 'empty_search_member_max';

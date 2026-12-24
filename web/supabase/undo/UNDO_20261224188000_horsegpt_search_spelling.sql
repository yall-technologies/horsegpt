drop function if exists horsegpt.member_search_near(text, integer);
drop function if exists horsegpt.search_spelling(text, text[]);
drop function if exists horsegpt.search_spelling_min();
drop function if exists horsegpt.spelling_fix(text, text[], real);
drop function if exists horsegpt.search_norm(text);
delete from horsegpt.setting_definitions where key = 'search_spelling_closeness';
delete from horsegpt.system_settings where key = 'search_spelling_closeness';

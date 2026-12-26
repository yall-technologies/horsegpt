-- Undo of 20261225200500_horsegpt_fair_decisions.sql. Undo the code first. Reports, legal letters and posts stay as they are.
-- Second looks and the word list go with their tables; the audit log keeps every decision.
drop trigger if exists group_posts_word_check on horsegpt.group_posts;
drop trigger if exists post_comments_word_check on horsegpt.post_comments;
drop trigger if exists posts_word_check on horsegpt.posts;
drop trigger if exists report_actions_tell_owner on horsegpt.report_actions;
drop function if exists horsegpt.admin_word_set(text, text, text);
drop function if exists horsegpt.admin_words();
drop function if exists horsegpt.word_check();
drop function if exists horsegpt.admin_legal_set(uuid, text, text);
drop function if exists horsegpt.admin_legal_list(boolean);
drop function if exists horsegpt.admin_second_look_decide(uuid, boolean, text);
drop function if exists horsegpt.admin_second_looks(boolean);
drop function if exists horsegpt.second_look_ask(uuid, text);
drop function if exists horsegpt.my_hidden_items();
drop function if exists horsegpt.hidden_tell_owner();
drop function if exists horsegpt.second_look_can(text);
delete from core.node_sources where home_table in ('second_looks', 'word_list');
drop table if exists horsegpt.word_list;
drop table if exists horsegpt.second_looks;
delete from horsegpt.setting_definitions where key in ('second_look_days', 'legal_answer_hours');
delete from horsegpt.system_settings where key in ('second_look_days', 'legal_answer_hours');
delete from horsegpt.rule_facts where source = 'switch' and rule_key in ('second_looks', 'word_list');
delete from horsegpt.feature_flags where key in ('second_looks', 'word_list');

-- Undo of 20261228000500_horsegpt_fair_decisions.sql. Undo the code first. Reports, legal letters and posts stay as they are.
-- The word list goes with its table. Second looks belong to the safety fixes and stay; the audit log keeps every decision.
drop trigger if exists group_posts_word_check on horsegpt.group_posts;
drop trigger if exists post_comments_word_check on horsegpt.post_comments;
drop trigger if exists posts_word_check on horsegpt.posts;
drop function if exists horsegpt.admin_word_set(text, text, text);
drop function if exists horsegpt.admin_words();
drop function if exists horsegpt.word_check();
drop function if exists horsegpt.admin_legal_set(uuid, text, text);
drop function if exists horsegpt.admin_legal_list(boolean);
drop function if exists horsegpt.admin_second_looks_done();
delete from core.node_sources where home_table = 'word_list';
drop table if exists horsegpt.word_list;
delete from horsegpt.setting_definitions where key = 'legal_answer_hours';
delete from horsegpt.system_settings where key = 'legal_answer_hours';
delete from horsegpt.rule_facts where source = 'switch' and rule_key in ('second_look', 'word_list');
delete from horsegpt.feature_flags where key = 'word_list';

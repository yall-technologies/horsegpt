-- Undo for migrations/20261220160000_horsegpt_rulebook_studio.sql
drop function if exists horsegpt.rulebook_record_page_check(text, int, text, text);
drop function if exists horsegpt.rulebook_set_setting(text, text, text);
drop function if exists horsegpt.rulebook_mark_change_reviewed(uuid, text);
drop function if exists horsegpt.rulebook_decide_link(uuid, text, text);
drop function if exists horsegpt.rulebook_decide_org(uuid, text, text, text);
drop table if exists horsegpt.rulebook_watch_pages;
drop table if exists horsegpt.rulebook_settings;
drop table if exists horsegpt.rulebook_changes;
drop table if exists horsegpt.rulebook_rules;
drop table if exists horsegpt.rulebook_links;
drop table if exists horsegpt.rulebook_programs;
drop table if exists horsegpt.rulebook_orgs;

-- Undo of 20261228000200_horsegpt_support_desk.sql. Undo the code first. Tickets and messages stay; who had a ticket, labels, ratings
-- and sorting rules go with their tables (the audit log keeps every change staff made to them).
drop trigger if exists support_messages_sort on horsegpt.support_messages;
drop function if exists horsegpt.svc_support_quiet_close();
drop function if exists horsegpt.admin_desk_numbers(integer);
drop function if exists horsegpt.support_my_rating(uuid);
drop function if exists horsegpt.support_rate(uuid, text, text);
drop function if exists horsegpt.admin_reply_save(uuid, text, text, text);
drop function if exists horsegpt.admin_sort_rule_save(uuid, jsonb, text);
drop function if exists horsegpt.admin_sort_rules();
drop function if exists horsegpt.admin_desk_set(uuid, uuid, text, text[]);
drop function if exists horsegpt.admin_desk(text, text, text, integer);
drop function if exists horsegpt.ticket_late(text, timestamptz, timestamptz);
drop function if exists horsegpt.support_sort();
delete from core.node_sources where home_table in ('support_desk', 'support_sort_rules');
drop table if exists horsegpt.support_sort_rules;
drop table if exists horsegpt.support_desk;
delete from horsegpt.setting_definitions where key in ('support_first_reply_days', 'support_solve_days', 'support_quiet_close_days', 'support_rating_days');
delete from horsegpt.system_settings where key in ('support_first_reply_days', 'support_solve_days', 'support_quiet_close_days', 'support_rating_days');

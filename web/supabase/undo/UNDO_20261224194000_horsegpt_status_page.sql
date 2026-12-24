-- Undo of 20261224194000_horsegpt_status_page.sql. Undo this branch's code first: the app calls these functions.
-- Loses the problems and updates staff posted. The audit log keeps its own copy.
drop function if exists horsegpt.admin_status_post(uuid, text, text[], text, text);
drop function if exists horsegpt.status_board();
delete from core.node_sources where home_table in ('status_notices', 'status_updates');
drop table if exists horsegpt.status_updates;
drop table if exists horsegpt.status_notices;
delete from horsegpt.setting_definitions where key in ('status_parts', 'status_history_days');
delete from horsegpt.system_settings where key in ('status_parts', 'status_history_days');

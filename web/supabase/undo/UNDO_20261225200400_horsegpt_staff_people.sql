-- Undo of 20261225200400_horsegpt_staff_people.sql. Undo the code first. Staff keep their access; private staff notes go with their table.
drop function if exists horsegpt.admin_looks(integer);
drop function if exists horsegpt.admin_member_look(uuid);
drop function if exists horsegpt.admin_note_remove(uuid);
drop function if exists horsegpt.admin_note_add(uuid, text);
drop function if exists horsegpt.admin_notes(uuid);
drop function if exists horsegpt.admin_staff_remove(uuid, text);
drop function if exists horsegpt.admin_staff_save(bigint, text, integer, text);
delete from core.node_sources where home_table = 'staff_notes';
drop table if exists horsegpt.staff_notes;
delete from horsegpt.setting_definitions where key = 'view_as_minutes';
delete from horsegpt.system_settings where key = 'view_as_minutes';

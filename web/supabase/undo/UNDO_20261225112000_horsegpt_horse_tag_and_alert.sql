-- Undo of 20261225112000_horsegpt_horse_tag_and_alert.sql. Take the screens back first: they call these functions.
-- Printed tags stop opening. Finders' notes hold how to reach people, so they are kept: their table stays, locked, and nothing is deleted from it.
drop function if exists horsegpt.horse_tag_save(uuid, boolean, text, uuid[], uuid[], boolean);
drop function if exists horsegpt.tell_parent_of_numbers(uuid, text, text, uuid);
drop function if exists horsegpt.horse_tag_open(text);
drop function if exists horsegpt.horse_tag_tell(text, text, text, text, text);
drop function if exists horsegpt.horse_tag_inbox(uuid);
drop function if exists horsegpt.horse_alert_post(uuid, text, date, text, text);
drop function if exists horsegpt.horse_alert_found(uuid);
drop function if exists horsegpt.horse_alerts_open();
drop function if exists horsegpt.horse_switch(text);
drop function if exists horsegpt.horse_tag_mine(uuid);
drop table if exists horsegpt.horse_tags;
drop table if exists horsegpt.horse_alerts;
drop function if exists horsegpt.horse_alert_stands(uuid);
drop function if exists horsegpt.horse_held_by(uuid, uuid, int);
delete from core.graph_pathways where source_table in ('horse_tags', 'horse_alerts');
delete from core.node_sources where home_table in ('horse_tags', 'horse_alerts');
delete from horsegpt.setting_definitions where key in ('horse_tags_on', 'horse_tag_notes_per_day', 'horse_tag_notes_per_visitor', 'horse_alerts_on', 'horse_alert_tell_followers');
delete from horsegpt.system_settings where key in ('horse_tags_on', 'horse_tag_notes_per_day', 'horse_tag_notes_per_visitor', 'horse_alerts_on', 'horse_alert_tell_followers');

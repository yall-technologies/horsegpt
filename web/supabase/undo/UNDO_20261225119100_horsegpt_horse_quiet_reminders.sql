-- Undo of 20261225119100_horsegpt_horse_quiet_reminders.sql. Take the screens back first. Items it stopped stay cancelled: opening them would send reminders for a horse that died.
drop trigger if exists horse_life_quiet on horsegpt.horse_life;
drop function if exists horsegpt.horse_quiet_reminders();
drop table if exists horsegpt.horse_quiet_events;
delete from core.graph_pathways where source_table = 'horse_quiet_events';
delete from core.node_sources where home_table = 'horse_quiet_events';
delete from horsegpt.setting_definitions where key in ('horse_died_stops_reminders', 'horse_title_kinds', 'horse_titles_shown', 'horse_page_guide_on');
delete from horsegpt.system_settings where key in ('horse_died_stops_reminders', 'horse_title_kinds', 'horse_titles_shown', 'horse_page_guide_on');

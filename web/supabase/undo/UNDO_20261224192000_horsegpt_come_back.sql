-- Undo of 20261224192000_horsegpt_come_back.sql. Undo this branch's code first: the app calls these functions.
-- Loses the counted days and first-horse dates.
drop trigger if exists animals_first_horse_added on horsegpt.animals;
drop trigger if exists animals_first_horse_claimed on horsegpt.animals;
drop function if exists horsegpt.admin_come_back();
drop function if exists horsegpt.note_active_day();
drop function if exists horsegpt.note_first_horse();
drop function if exists horsegpt.app_day(timestamptz);
delete from core.node_sources where home_table in ('member_active_days', 'member_first_horses');
drop table if exists horsegpt.member_active_days;
drop table if exists horsegpt.member_first_horses;
delete from horsegpt.setting_definitions where key in ('come_back_days', 'come_back_weeks');
delete from horsegpt.system_settings where key in ('come_back_days', 'come_back_weeks');

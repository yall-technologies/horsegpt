-- Undo of 20261226060300_horsegpt_travel_rigs_weather.sql. Put the older web version back first.
delete from core.node_sources where home_table in ('rig_facts', 'rig_checks', 'roadside_cards', 'weather_places');
drop table if exists horsegpt.weather_places;
drop table if exists horsegpt.roadside_cards;
drop table if exists horsegpt.rig_checks;
drop table if exists horsegpt.rig_facts;
drop function if exists horsegpt.guard_weather_places();
drop function if exists horsegpt.rig_can(uuid, text);
drop index if exists horsegpt.ranchsky_notes_owner_day_idx;
alter table horsegpt.ranchsky_notes drop column if exists rain_in;
alter table horsegpt.ranchsky_notes drop column if exists noted_on;
alter table horsegpt.ranchsky_notes drop column if exists kind;

-- Undo of 20261226010400_horsegpt_producer_season.sql. Put the older web version back first.
delete from core.node_sources where home_table in ('event_templates', 'event_series', 'event_series_shows', 'event_awards');
drop table if exists horsegpt.event_awards;
drop table if exists horsegpt.event_series_shows;
drop table if exists horsegpt.event_series;
drop table if exists horsegpt.event_templates;
drop function if exists horsegpt.series_mine(uuid);
drop function if exists horsegpt.event_template_save(uuid,jsonb,text);
drop function if exists horsegpt.event_use_template(uuid,uuid);
drop function if exists horsegpt.event_copy(uuid,date,text);
drop function if exists horsegpt.series_save(uuid,jsonb);
drop function if exists horsegpt.series_drop(uuid);
drop function if exists horsegpt.series_show_set(uuid,uuid,numeric);
drop function if exists horsegpt.series_standings(uuid);
drop function if exists horsegpt.award_save(uuid,jsonb);
drop function if exists horsegpt.award_drop(uuid);

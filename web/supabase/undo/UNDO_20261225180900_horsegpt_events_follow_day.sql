-- Undo of 20261225180900_horsegpt_events_follow_day.sql. Put the older web version back first.
delete from core.node_sources where home_table in ('event_follows', 'event_season_budgets');
drop trigger if exists results_up_next on horsegpt.results;
drop trigger if exists classes_draw_posted on horsegpt.classes;
drop function if exists horsegpt.calendar_feed_shows(text);
drop function if exists horsegpt.event_stall_friends(uuid);
drop function if exists horsegpt.class_up_next_tell();
drop function if exists horsegpt.class_draw_posted();
drop function if exists horsegpt.event_follow_notices_run();
drop function if exists horsegpt.my_event_follow(uuid);
drop function if exists horsegpt.event_follow_set(uuid, text, boolean);
drop table if exists horsegpt.event_season_budgets;
drop table if exists horsegpt.event_follows;

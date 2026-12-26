-- Undo of 20261226040300_horsegpt_race_leagues.sql. Put the older web version back first. The groups, their members and chats stay; the game part of them goes.
delete from core.node_sources where home_table = 'race_leagues';
drop function if exists horsegpt.race_league_list(boolean);
drop function if exists horsegpt.race_league_days(uuid);
drop function if exists horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid);
drop table if exists horsegpt.race_leagues;

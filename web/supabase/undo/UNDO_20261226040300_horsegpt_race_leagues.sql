-- Undo of 20261226040300_horsegpt_race_leagues.sql. Put the older web version back first. The groups, their members and chats stay; the game part of them goes.
delete from core.node_sources where home_table in ('race_leagues', 'race_league_seats');
drop trigger if exists group_members_race_seat on horsegpt.group_members;
drop trigger if exists race_scores_gone on horsegpt.race_scores;
drop function if exists horsegpt.race_league_list(boolean);
drop function if exists horsegpt.race_league_days(uuid);
drop function if exists horsegpt.race_league_start(text, text, text, boolean, text, date, date, integer, text, text, text, text, uuid, text);
drop table if exists horsegpt.race_league_seats;
drop table if exists horsegpt.race_leagues;
drop function if exists horsegpt.race_league_opened();
drop function if exists horsegpt.race_seat_moved();
drop function if exists horsegpt.race_score_gone();
drop function if exists horsegpt.race_league_counts(uuid, uuid);

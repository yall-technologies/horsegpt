-- Undo for migrations/20261219073300_horsegpt_statbook_follows_boards.sql (StatBook follows, boards and run detail).
-- Removes only what that file added: follows, alert log, boards and snapshots, scorecards, run media, goals, briefs, their
-- functions and the alert-kind switches. Admin changes stay in audit_log.

drop table if exists horsegpt.result_briefs;
drop trigger if exists season_goals_money_default on horsegpt.season_goals;
drop function if exists horsegpt.season_goals_money_default();
drop table if exists horsegpt.season_goals;
drop table if exists horsegpt.run_media;
drop table if exists horsegpt.run_scores;
drop function if exists horsegpt.snapshot_standings(text, int, jsonb);
drop table if exists horsegpt.standings_snapshots;
drop function if exists horsegpt.admin_save_standings_board(jsonb, text);
drop table if exists horsegpt.standings_boards;
delete from horsegpt.feature_flags where key like 'results\_alert\_%';
drop function if exists horsegpt.result_alert_opened(bigint);
drop table if exists horsegpt.result_alert_log;
drop function if exists horsegpt.alert_targets(text, text, text);
drop function if exists horsegpt.unfollow_target(text, text);
drop function if exists horsegpt.follow_target(text, text, text, text[], boolean, text);
drop table if exists horsegpt.result_follows;

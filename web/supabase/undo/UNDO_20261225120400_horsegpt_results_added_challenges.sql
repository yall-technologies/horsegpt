-- Undo of 20261225120400_horsegpt_results_added_challenges.sql. Put the older web version back first. Members' challenges go with it; added runs stay as they are.
drop trigger if exists app_runs_recheck on horsegpt.app_runs;
delete from core.node_sources where home_table in ('result_challenges', 'result_challenge_entries');
drop table if exists horsegpt.result_challenge_entries, horsegpt.result_challenges;
drop function if exists horsegpt.result_challenge_start(text, date, date);
drop function if exists horsegpt.result_challenge_peek(text);
drop function if exists horsegpt.result_challenge_join(text, text, text, text, text);
drop function if exists horsegpt.result_challenge_leave(uuid);
drop function if exists horsegpt.in_challenge(uuid);
drop function if exists horsegpt.app_run_checks(uuid[]);
drop function if exists horsegpt.app_run_say(uuid, text);
drop function if exists horsegpt.app_run_recheck();
drop function if exists horsegpt.app_run_key(horsegpt.app_runs);
delete from horsegpt.setting_definitions where app_id = 'results-standings' and key in ('challenge_points_run', 'challenge_points_check', 'challenge_points_win', 'challenges_max', 'challenge_people_max', 'challenge_days_max');
delete from horsegpt.system_settings where key in ('challenge_points_run', 'challenge_points_check', 'challenge_points_win', 'challenges_max', 'challenge_people_max', 'challenge_days_max');
delete from horsegpt.feature_flags where key = 'results_challenges';

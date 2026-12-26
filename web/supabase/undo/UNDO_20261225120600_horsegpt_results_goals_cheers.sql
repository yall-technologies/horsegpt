-- Undo of 20261225120600_horsegpt_results_goals_cheers.sql. Put the older web version back first. Members' goals, cheers and follow choices go with it.
delete from core.node_sources where home_table in ('result_goals', 'result_cheers');
drop function if exists horsegpt.result_goal_save(integer, text, text, integer);
drop function if exists horsegpt.result_cheer_save(text, boolean);
drop function if exists horsegpt.result_cheer_counts(text[]);
drop function if exists horsegpt.result_follow_choose(uuid, text, boolean, boolean);
drop function if exists horsegpt.svc_result_follow_tell_some(text, text, text, text, text[], text[], text);
drop table if exists horsegpt.result_goals, horsegpt.result_cheers;
alter table horsegpt.result_follows drop column if exists tell, drop column if exists quiet, drop column if exists pinned;
delete from horsegpt.ai_tool_registry where tool_key = 'result_following';
delete from horsegpt.setting_definitions where app_id = 'results-standings' and key in ('results_goals_max', 'results_cheers_per_day', 'results_facts_least', 'results_facts_runs', 'results_brief_days', 'results_fix_notes');
delete from horsegpt.system_settings where key in ('results_goals_max', 'results_cheers_per_day', 'results_facts_least', 'results_facts_runs', 'results_brief_days', 'results_fix_notes');
delete from horsegpt.feature_flags where key in ('results_goals', 'results_cheers');

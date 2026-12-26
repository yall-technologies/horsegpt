-- Undo of 20261225120500_horsegpt_results_videos.sql. Put the older web version back first. The posts and their videos stay; only which run they show goes.
delete from core.node_sources where home_table = 'result_videos';
drop table if exists horsegpt.result_videos;
drop function if exists horsegpt.result_video_add(uuid, text, text);
drop function if exists horsegpt.result_video_drop(uuid);
drop function if exists horsegpt.result_video_runs(text[]);
delete from horsegpt.setting_definitions where app_id = 'results-standings' and key in ('results_videos_member', 'results_videos_shown');
delete from horsegpt.system_settings where key in ('results_videos_member', 'results_videos_shown');
delete from horsegpt.feature_flags where key = 'results_videos';

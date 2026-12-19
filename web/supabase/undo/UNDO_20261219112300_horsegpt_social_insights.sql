-- Undo 20261219112300 (Corral W39). Removes views, daily roll-ups and insight reads.
begin;
drop function if exists horsegpt.my_post_insights(integer);
drop function if exists horsegpt.social_rollup_insights(date);
drop table if exists horsegpt.live_stats;
drop function if exists horsegpt.stream_owner(uuid);
drop table if exists horsegpt.page_daily_stats;
drop table if exists horsegpt.post_daily_stats;
drop table if exists horsegpt.page_views;
drop table if exists horsegpt.post_views;
delete from horsegpt.feature_flags where key = 'social_insights';
delete from horsegpt.system_settings where key = 'social_insights_days';
commit;

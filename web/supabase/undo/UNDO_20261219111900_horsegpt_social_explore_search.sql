-- Undo 20261219111900 (Corral W35). Removes post search, popular posts and recent searches.
begin;
drop function if exists horsegpt.social_popular(integer, integer);
drop function if exists horsegpt.social_search_posts(text, integer, timestamptz);
drop function if exists horsegpt.social_post_listable(uuid);
drop table if exists horsegpt.post_searches;
drop index if exists horsegpt.posts_search_text;
alter table horsegpt.posts drop column if exists search_text;
delete from horsegpt.feature_flags where key = 'social_explore';
delete from horsegpt.system_settings where key in ('social_popular_days', 'social_popular_count', 'social_recent_searches', 'social_search_results');
commit;

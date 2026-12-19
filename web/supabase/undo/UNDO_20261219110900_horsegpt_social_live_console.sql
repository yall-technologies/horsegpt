-- Undo 20261219110900 (Corral W20 + W21). Removes streams, podcasts, communities and scheduled posts with their
-- functions. Posts already published from the console stay.
begin;
drop function if exists horsegpt.social_publish_due(integer);
drop function if exists horsegpt.community_list(integer);
drop function if exists horsegpt.community_join(uuid);
drop trigger if exists communities_owner_member on horsegpt.communities;
drop function if exists horsegpt.community_owner_member();
drop table if exists horsegpt.scheduled_posts;
drop table if exists horsegpt.community_members;
drop table if exists horsegpt.communities;
drop table if exists horsegpt.podcast_episodes;
drop table if exists horsegpt.streams;
drop function if exists horsegpt.social_item_visible(uuid, text);
drop function if exists horsegpt.social_item_audience_default();
commit;

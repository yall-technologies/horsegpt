-- Undo 20261219111200 (Corral W26). Removes stories, highlights, stickers, answers and views.
begin;
drop function if exists horsegpt.stories_tray(integer);
drop table if exists horsegpt.story_answers;
drop table if exists horsegpt.story_stickers;
drop table if exists horsegpt.story_views;
drop table if exists horsegpt.highlight_items;
drop table if exists horsegpt.highlights;
drop table if exists horsegpt.stories;
drop function if exists horsegpt.story_owner(uuid);
drop function if exists horsegpt.story_visible(uuid);
drop function if exists horsegpt.social_story_expiry();
delete from horsegpt.feature_flags where key = 'social_stories';
delete from horsegpt.system_settings where key in ('social_story_hours', 'social_story_edit_minutes');
commit;

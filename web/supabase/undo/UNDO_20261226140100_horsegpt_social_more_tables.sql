-- Undo of 20261226140100_horsegpt_social_more_tables.sql. Undo the later social files first, and put the older web version back.
-- What members kept in these tables goes; their posts and comments stay. The bucket and its files stay, closed to everybody.
-- Words written for paying members stay with their writers' posts no longer.
delete from horsegpt.post_edits where members_only;
alter table horsegpt.post_edits drop column if exists members_only;
drop policy if exists horsegpt_post_media_group_insert on storage.objects;
drop policy if exists horsegpt_post_files_select on storage.objects;
drop policy if exists horsegpt_post_files_insert on storage.objects;
drop policy if exists horsegpt_post_files_delete on storage.objects;
drop function if exists horsegpt.post_file_ok(text);
drop function if exists horsegpt.group_file_mine(text);
delete from core.node_sources where home_table in ('post_sets', 'post_set_items', 'post_set_people', 'post_extras', 'post_lives', 'post_people', 'friend_asks', 'post_notes', 'post_note_votes', 'post_boosts', 'social_links', 'social_days');
drop table if exists horsegpt.social_days;
drop table if exists horsegpt.social_links;
drop table if exists horsegpt.post_boosts;
drop table if exists horsegpt.post_note_votes;
drop table if exists horsegpt.post_notes;
drop table if exists horsegpt.friend_asks;
drop table if exists horsegpt.post_people;
drop table if exists horsegpt.post_lives;
drop table if exists horsegpt.post_extras;
drop table if exists horsegpt.post_set_people;
drop table if exists horsegpt.post_set_items;
drop table if exists horsegpt.post_sets;
alter table horsegpt.social_prefs drop column if exists break_minutes;
alter table horsegpt.group_members drop column if exists kept_on_top;
alter table horsegpt.groups drop column if exists members_only, drop column if exists allow_anonymous, drop column if exists topics;

-- Undo 20261219111030 (Corral W22). Removes the public door views; visitors see nothing from Corral again.
begin;
drop view if exists horsegpt.public_groups_v;
drop view if exists horsegpt.public_pages_v;
drop view if exists horsegpt.public_posts_v;
drop view if exists horsegpt.public_people_v;
drop function if exists horsegpt.social_door_person(uuid);
drop function if exists horsegpt.social_field_public(uuid, text);
alter table horsegpt.posts drop column if exists share_list;
alter table horsegpt.posts drop column if exists friends_only;
alter table horsegpt.posts drop column if exists deleted_at;
alter table horsegpt.posts drop column if exists status;
alter table horsegpt.posts drop column if exists members_only;
drop function if exists horsegpt.social_post_members_only_default();
commit;

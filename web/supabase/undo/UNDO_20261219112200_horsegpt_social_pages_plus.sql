-- Undo 20261219112200 (Corral W38). Removes page buttons, recommendations, bulletins and acting as a page.
begin;
drop function if exists horsegpt.my_managed_pages();
drop function if exists horsegpt.comment_actors(uuid);
drop function if exists horsegpt.post_actors(uuid[]);
drop trigger if exists post_comments_actor_page on horsegpt.post_comments;
drop trigger if exists posts_actor_page on horsegpt.posts;
drop function if exists horsegpt.actor_page_rule();
alter table horsegpt.post_comments drop column if exists actor_page_id;
alter table horsegpt.posts drop column if exists actor_page_id;
drop function if exists horsegpt.page_recommend_score(uuid);
drop table if exists horsegpt.bulletin_posts;
drop table if exists horsegpt.recommendations;
drop function if exists horsegpt.recommendations_rules();
drop table if exists horsegpt.page_buttons;
drop function if exists horsegpt.page_manager(uuid);
commit;

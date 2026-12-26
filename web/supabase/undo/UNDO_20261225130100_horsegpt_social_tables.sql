-- Undo of 20261225130100_horsegpt_social_tables.sql. Undo the later social files first and put the older web version back.
-- The posts and comments stay. What goes: saves, votes, lists, views, likes on comments, feed choices, edits' older words, and who shared contact with a page.
delete from core.node_sources where home_table in ('social_prefs', 'social_lists', 'social_list_people', 'post_saves', 'post_votes', 'post_views', 'post_edits', 'comment_likes', 'feed_choices', 'follow_contacts');
drop table if exists horsegpt.follow_contacts, horsegpt.feed_choices, horsegpt.comment_likes, horsegpt.post_edits, horsegpt.post_views, horsegpt.post_votes, horsegpt.post_saves, horsegpt.social_list_people, horsegpt.social_lists, horsegpt.social_prefs;
alter table horsegpt.group_members drop column if exists answers;
alter table horsegpt.groups drop column if exists rules, drop column if exists join_questions, drop column if exists approve_posts, drop column if exists block_links, drop column if exists parent_id;
alter table horsegpt.post_comments drop column if exists parent_id, drop column if exists photo, drop column if exists pinned_at, drop column if exists edited_at, drop column if exists tucked_at;
drop index if exists horsegpt.posts_words_idx;
alter table horsegpt.posts drop column if exists kind, drop column if exists state, drop column if exists circle, drop column if exists circle_ref, drop column if exists group_id, drop column if exists as_profile,
  drop column if exists quote_of, drop column if exists publish_at, drop column if exists expires_at, drop column if exists state_at, drop column if exists state_before, drop column if exists pinned_at, drop column if exists edited_at,
  drop column if exists highlight, drop column if exists place, drop column if exists alts, drop column if exists topics, drop column if exists who_comments, drop column if exists hide_counts,
  drop column if exists poll_options, drop column if exists poll_ends_at;

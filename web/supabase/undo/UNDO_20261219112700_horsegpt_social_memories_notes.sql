-- Undo 20261219112700 (Corral W43). Removes memories, context notes, activity, saves and collections, AI labels,
-- bells and quiet hours.
begin;
drop trigger if exists posts_ring_bells on horsegpt.posts;
drop function if exists horsegpt.posts_ring_bells();
drop table if exists horsegpt.quiet_hours;
drop table if exists horsegpt.notify_bells;
drop table if exists horsegpt.ai_labels;
drop function if exists horsegpt.ai_label_rule();
drop table if exists horsegpt.collection_items;
drop table if exists horsegpt.collection_members;
drop table if exists horsegpt.collections;
drop function if exists horsegpt.collection_in(uuid);
drop function if exists horsegpt.collection_owner_is_me(uuid);
drop table if exists horsegpt.saves;
drop table if exists horsegpt.break_prefs;
drop function if exists horsegpt.activity_tick();
drop table if exists horsegpt.activity_time;
drop view if exists horsegpt.activity_log;
drop function if exists horsegpt.post_context_notes(uuid[]);
drop table if exists horsegpt.note_ratings;
drop table if exists horsegpt.context_notes;
drop function if exists horsegpt.context_note_rule();
drop function if exists horsegpt.note_shown(uuid);
drop function if exists horsegpt.my_friend_anniversaries();
drop view if exists horsegpt.memories;
delete from horsegpt.feature_flags where key in ('social_memories', 'social_context_notes', 'social_ai_captions', 'social_ai_translate', 'social_ai_alt_text', 'social_ai_labels', 'social_ai_answers', 'social_ai_comment_summary');
delete from horsegpt.system_settings where key in ('social_note_helpful_threshold', 'social_note_min_raters');
commit;

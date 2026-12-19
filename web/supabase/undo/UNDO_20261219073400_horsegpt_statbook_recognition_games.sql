-- Undo for migrations/20261219073400_horsegpt_statbook_recognition_games.sql (StatBook recognition and fan games).
-- Removes only what that file added. Admin changes stay in audit_log.

drop function if exists horsegpt.fan_leaderboard(int);
drop function if exists horsegpt.answer_trivia(uuid, int);
drop table if exists horsegpt.trivia_answers;
drop table if exists horsegpt.trivia_questions;
drop function if exists horsegpt.fan_vote_tally(text);
drop table if exists horsegpt.fan_votes;
drop function if exists horsegpt.admin_score_fan_pick(uuid, text, text[]);
drop function if exists horsegpt.admin_open_fan_pick(text, text, text, text[], timestamptz);
drop function if exists horsegpt.make_fan_pick(uuid, text, text[]);
drop function if exists horsegpt.score_challenge(uuid);
drop table if exists horsegpt.fan_pick_entries;
drop table if exists horsegpt.fan_picks;
drop function if exists horsegpt.join_challenge(uuid);
drop function if exists horsegpt.start_challenge(text, text, date, date, uuid, text);
drop table if exists horsegpt.challenge_members cascade;
drop function if exists horsegpt.challenge_visible(uuid) cascade;
drop table if exists horsegpt.result_challenges;
drop function if exists horsegpt.award_badge(uuid, text, text, text);
drop table if exists horsegpt.result_badges;
drop view if exists horsegpt.arena_regulars;
drop view if exists horsegpt.arena_records;
drop function if exists horsegpt.save_arena(jsonb, uuid);
drop table if exists horsegpt.arena_events;
drop table if exists horsegpt.arenas;

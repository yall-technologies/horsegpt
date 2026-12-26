-- Undo of 20261225120100_horsegpt_results_members.sql. Put the older web version back first. Members' notes, votes, follows and answers go with it.
delete from core.node_sources where home_table in ('result_marks', 'result_votes', 'result_favorites', 'result_follows', 'result_guesses', 'result_questions', 'standing_days');
drop function if exists horsegpt.result_mark_save(text, text, date, uuid, integer, text);
drop function if exists horsegpt.result_vote_save(text, text);
drop function if exists horsegpt.result_vote_counts(text[]);
drop function if exists horsegpt.result_favorite_save(text, text);
drop function if exists horsegpt.result_favorite_counts(text);
drop function if exists horsegpt.result_follow_save(text, text, text, text, text[]);
drop function if exists horsegpt.result_follow_drop(text, text, text);
drop function if exists horsegpt.result_follow_update(uuid, text[], boolean);
drop function if exists horsegpt.svc_result_follow_tell(text, text, text, text[], text);
drop function if exists horsegpt.svc_result_follow_due(integer);
drop function if exists horsegpt.svc_result_guess(uuid, date, integer);
drop table if exists horsegpt.result_marks, horsegpt.result_votes, horsegpt.result_favorites, horsegpt.result_follows, horsegpt.result_guesses, horsegpt.result_questions, horsegpt.standing_days;

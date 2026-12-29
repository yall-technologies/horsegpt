-- Undo of 20261226169950_horsegpt_answer_timing.sql. The web app works with or without it: a time that can't be saved is only logged.
-- The times saved so far are lost. Usage, cost and answers stay.
drop function if exists horsegpt.svc_answer_timing(uuid, uuid, uuid, uuid, text, integer, integer, integer, integer, integer, integer, integer);
drop index if exists horsegpt.ai_usage_message_idx;
alter table horsegpt.ai_usage drop constraint if exists ai_usage_timing_check, drop constraint if exists ai_usage_answered_from_check;
alter table horsegpt.ai_usage
  drop column if exists first_word_ms, drop column if exists first_sign_ms, drop column if exists before_ai_ms, drop column if exists lookup_ms,
  drop column if exists total_ms, drop column if exists ai_steps, drop column if exists lookups, drop column if exists tries, drop column if exists answered_from;

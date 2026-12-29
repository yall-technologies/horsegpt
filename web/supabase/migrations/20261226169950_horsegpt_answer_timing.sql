-- How long a member waits for a chat answer, kept with the AI usage row of that answer, so Admin can show it.
-- Adds nine empty columns and one server-only function. Changes no saved row. Holds no words from a question or an answer.
-- Undo: supabase/undo/UNDO_20261226169950_horsegpt_answer_timing.sql
alter table horsegpt.ai_usage
  add column if not exists first_word_ms integer,
  add column if not exists first_sign_ms integer,
  add column if not exists before_ai_ms integer,
  add column if not exists lookup_ms integer,
  add column if not exists total_ms integer,
  add column if not exists ai_steps integer,
  add column if not exists lookups integer,
  add column if not exists tries integer,
  add column if not exists answered_from text;
alter table horsegpt.ai_usage drop constraint if exists ai_usage_timing_check;
alter table horsegpt.ai_usage add constraint ai_usage_timing_check check (
  least(first_word_ms, first_sign_ms, before_ai_ms, lookup_ms, total_ms, ai_steps, lookups, tries) >= 0) not valid;
alter table horsegpt.ai_usage drop constraint if exists ai_usage_answered_from_check;
alter table horsegpt.ai_usage add constraint ai_usage_answered_from_check check (answered_from in ('ai', 'small_ai', 'saved_answer')) not valid;
comment on column horsegpt.ai_usage.first_word_ms is 'From the question reaching the server to the first word of the answer that stayed on screen. Empty when unknown.';
comment on column horsegpt.ai_usage.first_sign_ms is 'From the question reaching the server to the first line sent back';
comment on column horsegpt.ai_usage.before_ai_ms is 'From the question reaching the server to the AI being asked';
comment on column horsegpt.ai_usage.lookup_ms is 'Time the AI spent waiting on lookups. Lookups at the same time count once.';
comment on column horsegpt.ai_usage.total_ms is 'From the question reaching the server to the answer being saved';
comment on column horsegpt.ai_usage.ai_steps is 'AI calls made for the answer, over every try';
comment on column horsegpt.ai_usage.lookups is 'Lookups and actions the AI asked for';
comment on column horsegpt.ai_usage.tries is 'AI accounts or models tried for the answer';
comment on column horsegpt.ai_usage.answered_from is 'ai, small_ai (the quick model, checked) or saved_answer (no AI was asked)';
create index if not exists ai_usage_conversation_idx on horsegpt.ai_usage (conversation_id, created_at desc) where conversation_id is not null;

-- Every try for one answer gets the answer's message id. The times go on ONE row, the try that answered, so a count of rows with total_ms is a count of answers.
-- An answer no AI was asked for gets a row of its own.
create or replace function horsegpt.svc_answer_timing(p_conversation uuid, p_user uuid, p_message uuid, p_from text, p_total_ms integer,
  p_first_word_ms integer, p_first_sign_ms integer, p_before_ai_ms integer, p_lookup_ms integer, p_ai_steps integer, p_lookups integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_since timestamptz; v_id bigint; v_tries integer; c_travel constant interval := interval '1 second';
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  v_since := now() - make_interval(secs => p_total_ms / 1000.0) - c_travel;
  if p_from = 'saved_answer' then
    insert into horsegpt.ai_usage (user_id, conversation_id, message_id, job, outcome, ms, tries)
    values (p_user, p_conversation, p_message, 'chat:saved', 'ok', p_total_ms, 0) returning id into v_id;
    v_tries := 0;
  else
    select count(*) into v_tries from horsegpt.ai_usage u
     where u.conversation_id = p_conversation and u.created_at >= v_since and u.job like 'chat:%' and u.total_ms is null and u.message_id is null;
    select u.id into v_id from horsegpt.ai_usage u
     where u.conversation_id = p_conversation and u.created_at >= v_since and u.job like 'chat:%' and u.total_ms is null and u.message_id is null
     order by (u.outcome <> 'failed') desc, u.created_at desc, u.id desc limit 1;
    if v_id is null then return false; end if;
    update horsegpt.ai_usage u set message_id = p_message
     where u.conversation_id = p_conversation and u.created_at >= v_since and u.job like 'chat:%' and u.total_ms is null and u.message_id is null;
  end if;
  update horsegpt.ai_usage u set total_ms = p_total_ms, first_word_ms = p_first_word_ms, first_sign_ms = p_first_sign_ms, before_ai_ms = p_before_ai_ms,
    lookup_ms = p_lookup_ms, ai_steps = p_ai_steps, lookups = p_lookups, tries = v_tries, answered_from = p_from
   where u.id = v_id;
  return true;
end $$;
revoke all on function horsegpt.svc_answer_timing(uuid, uuid, uuid, text, integer, integer, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function horsegpt.svc_answer_timing(uuid, uuid, uuid, text, integer, integer, integer, integer, integer, integer, integer) to service_role;

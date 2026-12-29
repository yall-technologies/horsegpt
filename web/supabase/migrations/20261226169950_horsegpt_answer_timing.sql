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
do $$ begin
  if not exists (select 1 from pg_constraint c where c.conrelid = 'horsegpt.ai_usage'::regclass and c.conname = 'ai_usage_timing_check') then
    alter table horsegpt.ai_usage add constraint ai_usage_timing_check check (
      least(first_word_ms, first_sign_ms, before_ai_ms, lookup_ms, total_ms, ai_steps, lookups, tries) >= 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint c where c.conrelid = 'horsegpt.ai_usage'::regclass and c.conname = 'ai_usage_answered_from_check') then
    alter table horsegpt.ai_usage add constraint ai_usage_answered_from_check check (answered_from in ('ai', 'small_ai', 'saved_answer')) not valid;
  end if;
end $$;
comment on column horsegpt.ai_usage.first_word_ms is 'From the question reaching the server to the first word of the answer that stayed on screen. Empty when unknown.';
comment on column horsegpt.ai_usage.first_sign_ms is 'From the question reaching the server to the first line sent back';
comment on column horsegpt.ai_usage.before_ai_ms is 'From the question reaching the server to the AI being asked';
comment on column horsegpt.ai_usage.lookup_ms is 'Time the AI spent waiting on lookups. Lookups at the same time count once.';
comment on column horsegpt.ai_usage.total_ms is 'From the question reaching the server to the answer being saved';
comment on column horsegpt.ai_usage.ai_steps is 'AI calls made for the answer, over every try';
comment on column horsegpt.ai_usage.lookups is 'Lookups and actions the AI asked for';
comment on column horsegpt.ai_usage.tries is 'AI accounts or models tried for the answer';
comment on column horsegpt.ai_usage.answered_from is 'ai, small_ai (the quick model, checked) or saved_answer (no AI was asked). Empty when no AI could be asked at all';
create index if not exists ai_usage_message_idx on horsegpt.ai_usage (message_id) where message_id is not null;

-- The chat makes one answer id when a question starts, and every try is saved with it in message_id. Here those tries get the saved
-- message's own id instead, so two answers at once in one chat never share a row. The times go on ONE row, the try that answered, so a
-- count of rows with total_ms is a count of answers. An answer from a saved one, and a question no AI could be asked, get a row of their own.
create or replace function horsegpt.svc_answer_timing(p_conversation uuid, p_user uuid, p_answer uuid, p_message uuid, p_from text, p_total_ms integer,
  p_first_word_ms integer, p_first_sign_ms integer, p_before_ai_ms integer, p_lookup_ms integer, p_ai_steps integer, p_lookups integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_tries integer; v_from text := p_from;
begin
  if (select auth.uid()) is not null then raise exception 'Server only' using errcode = '42501'; end if;
  select count(*) into v_tries from horsegpt.ai_usage u where u.message_id = p_answer and u.job like 'chat:%' and u.total_ms is null;
  if p_from = 'saved_answer' or (v_tries = 0 and p_message is null) then
    if p_from <> 'saved_answer' then v_from := null; end if;
    insert into horsegpt.ai_usage (user_id, conversation_id, job, outcome, ms)
    values (p_user, p_conversation, case when v_from is null then 'chat:none' else 'chat:saved' end, case when v_from is null then 'failed' else 'ok' end, p_total_ms)
    returning id into v_id;
  else
    select u.id into v_id from horsegpt.ai_usage u where u.message_id = p_answer and u.job like 'chat:%' and u.total_ms is null
     order by (u.outcome <> 'failed') desc, u.created_at desc, u.id desc limit 1;
    if v_id is null then return false; end if;
  end if;
  update horsegpt.ai_usage u set message_id = coalesce(p_message, p_answer) where u.message_id = p_answer or u.id = v_id;
  update horsegpt.ai_usage u set total_ms = p_total_ms, first_word_ms = p_first_word_ms, first_sign_ms = p_first_sign_ms, before_ai_ms = p_before_ai_ms,
    lookup_ms = p_lookup_ms, ai_steps = p_ai_steps, lookups = p_lookups, tries = v_tries, answered_from = v_from
   where u.id = v_id;
  return true;
end $$;
revoke all on function horsegpt.svc_answer_timing(uuid, uuid, uuid, uuid, text, integer, integer, integer, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function horsegpt.svc_answer_timing(uuid, uuid, uuid, uuid, text, integer, integer, integer, integer, integer, integer, integer) to service_role;

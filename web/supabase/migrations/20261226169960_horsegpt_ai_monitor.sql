-- Speed and accuracy of the AI in Admin: chat and the paper reader, by model and by day, beside targets Admin can change.
-- Before: an answer test run held only "passed" and "total", so a wrong answer looked the same as a careful "I don't know", and speed was nowhere.
-- Now: a run also says how many were right, handed on, unproven and wrong, which code it ran on, which questions it used and whether a real AI answered.
-- Adds eight columns to answer_test_runs, one to answer_test_results, one index, seven settings and three functions. Changes no saved row.
-- Admins only: the two tables keep their admin-only rule, and each function checks for an admin first. No function gives back a question, an answer or a member.
-- NOT APPLIED: waits for the owner's go by name. Undo: supabase/undo/UNDO_20261226169960_horsegpt_ai_monitor.sql

alter table horsegpt.answer_test_runs
  add column kind text not null default 'chat' check (kind in ('chat', 'paper')),
  add column real_ai boolean not null default true,
  add column code_version text check (code_version ~ '^[0-9a-f]{7,40}$'),
  add column test_set text check (char_length(btrim(test_set)) between 2 and 80),
  add column right_count integer check (right_count >= 0),
  add column handed_on integer check (handed_on >= 0),
  add column unproven integer check (unproven >= 0),
  add column wrong integer check (wrong >= 0),
  add constraint answer_test_runs_sorted check (num_nonnulls(right_count, handed_on, unproven, wrong) = 0
    or (num_nonnulls(right_count, handed_on, unproven, wrong, passed, total) = 6
        and passed = right_count and total = right_count + handed_on + unproven + wrong));
comment on column horsegpt.answer_test_runs.real_ai is 'False when a stand-in answered instead of a real AI. Admin never counts such a run toward a target.';

alter table horsegpt.answer_test_results
  add column verdict text check (verdict in ('right', 'handed_on', 'unproven', 'wrong'));

-- The same run can't be saved twice.
create unique index answer_test_runs_saved_once on horsegpt.answer_test_runs (kind, model, code_version, test_set, started_at)
  where code_version is not null;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ai_target_on_screen_seconds', '1'::jsonb, false, false, 'Chat: something should show on the screen within this time, such as a named look-up step. AI & Cost marks it when missed.', 'number', 0.1, 120, null, false, 'Something on the screen', 'AI targets', 'seconds'),
  ('ai_target_first_word_seconds', '1'::jsonb, false, false, 'Chat: the first word should be on the screen within this time in a typical answer. AI & Cost marks it when missed.', 'number', 0.1, 120, null, false, 'First word, typical', 'AI targets', 'seconds'),
  ('ai_target_first_word_slow_seconds', '2'::jsonb, false, false, 'Chat: the first word should be on the screen within this time in 95 of 100 answers. AI & Cost marks it when missed.', 'number', 0.1, 120, null, false, 'First word, slow end', 'AI targets', 'seconds'),
  ('ai_target_answer_seconds', '8'::jsonb, false, false, 'Chat: a typical answer should be finished within this time. AI & Cost marks it when missed.', 'number', 0.5, 600, null, false, 'Whole answer, typical', 'AI targets', 'seconds'),
  ('ai_target_tokens_per_second', '30'::jsonb, false, false, 'Chat: once it starts, a typical answer should be written at least this fast. A token is about four letters. AI & Cost marks it when missed.', 'number', 1, 10000, null, false, 'Writing speed, typical', 'AI targets', 'tokens a second'),
  ('ai_target_chat_wrong', '0'::jsonb, false, false, 'Chat: the most wrong answers a test run may have. Any wrong answer still stands out on AI & Cost.', 'integer', 0, 1000, null, false, 'Wrong answers, chat test', 'AI targets', 'answers'),
  ('ai_target_paper_wrong', '0'::jsonb, false, false, 'Paper reader: the most papers a test run may read wrong. Any wrong one still stands out on AI & Cost.', 'integer', 0, 1000, null, false, 'Wrong papers, reader test', 'AI targets', 'papers')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.category = 'AI targets'
on conflict (key) do nothing;

-- Speed from the usage log: one row for each part (chat, paper), one for each model in it, and one for each day.
-- A row in the log is one whole try by one model, with all its steps. Chat is every chat try that belongs to a conversation, so the ad writer is left out.
-- An answer is the one row of it that holds total_ms (change file 20261226169950). An answer sent from a saved one (chat:saved) is an answer, but not a try.
-- Times leave out tries that failed or were stopped. The timing columns are read by name, so this works before they exist, and older rows leave those numbers empty, never 0.
create function horsegpt.admin_ai_speed(p_days integer default 30, p_model text default null)
returns table (area text, model text, day date, tries integer, failed integer, stopped integer, try_typical_ms integer, try_slow_ms integer,
               answers integer, answer_typical_ms integer, answer_slow_ms integer, first_typical_ms integer, first_slow_ms integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see AI speed' using errcode = '42501'; end if;
  return query
  with u as (
    select case when r.job like 'chat:%' then 'chat' else 'paper' end as area, coalesce(r.model, 'unknown') as model,
           (r.created_at at time zone 'utc')::date as day, r.outcome, r.ms, r.job <> 'chat:saved' as is_try,
           r.outcome in ('ok', 'backup') as fine, (to_jsonb(r) ->> 'total_ms')::integer as total_ms, (to_jsonb(r) ->> 'first_word_ms')::integer as first_ms
      from horsegpt.ai_usage r
     where r.created_at >= (date_trunc('day', now() at time zone 'utc') - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90) - 1)) at time zone 'utc'
       and ((r.job like 'chat:%' and r.conversation_id is not null) or r.job like 'read:%')
  ), picked as (
    select u.area, null::text as model, null::date as day, u.outcome, u.ms, u.is_try, u.fine, u.total_ms, u.first_ms from u
    union all select u.area, u.model, null, u.outcome, u.ms, u.is_try, u.fine, u.total_ms, u.first_ms from u where u.is_try
    union all select u.area, null, u.day, u.outcome, u.ms, u.is_try, u.fine, u.total_ms, u.first_ms from u where p_model is null or (u.is_try and u.model = p_model)
  )
  select p.area, p.model, p.day, (count(*) filter (where p.is_try))::integer, (count(*) filter (where p.is_try and p.outcome = 'failed'))::integer,
         (count(*) filter (where p.is_try and p.outcome = 'stopped'))::integer,
         round(percentile_cont(0.5) within group (order by p.ms) filter (where p.is_try and p.fine))::integer,
         round(percentile_cont(0.95) within group (order by p.ms) filter (where p.is_try and p.fine))::integer,
         (count(p.total_ms) filter (where p.fine))::integer,
         round(percentile_cont(0.5) within group (order by p.total_ms) filter (where p.fine))::integer,
         round(percentile_cont(0.95) within group (order by p.total_ms) filter (where p.fine))::integer,
         round(percentile_cont(0.5) within group (order by p.first_ms) filter (where p.fine and p.total_ms is not null))::integer,
         round(percentile_cont(0.95) within group (order by p.first_ms) filter (where p.fine and p.total_ms is not null))::integer
    from picked p group by p.area, p.model, p.day
   order by p.area, p.day desc nulls first, 4 desc, p.model;
end $$;

-- Where the time goes in a finished chat answer, and what one answer takes. No row when no answer has its times yet.
-- Tokens are added up over every try of the answer. Writing speed only uses answers made in one AI call, where every token written is the answer.
create function horsegpt.admin_ai_answers(p_days integer default 30)
returns table (answers integer, sign_typical_ms integer, sign_slow_ms integer, before_typical_ms integer, before_slow_ms integer, lookup_typical_ms integer, lookup_slow_ms integer,
               first_typical_ms integer, first_slow_ms integer, total_typical_ms integer, total_slow_ms integer, ai_calls numeric, lookups numeric, tries numeric,
               tokens_read integer, tokens_written integer, tokens_per_second numeric, from_ai integer, from_small_ai integer, from_saved integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see AI speed' using errcode = '42501'; end if;
  return query
  with u as (
    select r.message_id, r.outcome, r.input_tokens, r.output_tokens, to_jsonb(r) as j from horsegpt.ai_usage r
     where r.created_at >= (date_trunc('day', now() at time zone 'utc') - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90) - 1)) at time zone 'utc'
       and r.job like 'chat:%' and r.conversation_id is not null
  ), tokens as (
    select u.message_id, sum(u.input_tokens) as tin, sum(u.output_tokens) as tout from u where u.message_id is not null group by u.message_id
  ), a as (
    select t.*, k.tin, k.tout
      from (select u.message_id, x.* from u cross join lateral jsonb_to_record(u.j) as x(total_ms integer, first_word_ms integer, first_sign_ms integer, before_ai_ms integer,
              lookup_ms integer, ai_steps integer, lookups integer, tries integer, answered_from text)
             where u.outcome in ('ok', 'backup') and x.total_ms is not null) t
      left join tokens k on k.message_id = t.message_id
  )
  select count(*)::integer,
         round(percentile_cont(0.5) within group (order by a.first_sign_ms))::integer, round(percentile_cont(0.95) within group (order by a.first_sign_ms))::integer,
         round(percentile_cont(0.5) within group (order by a.before_ai_ms))::integer, round(percentile_cont(0.95) within group (order by a.before_ai_ms))::integer,
         round(percentile_cont(0.5) within group (order by a.lookup_ms))::integer, round(percentile_cont(0.95) within group (order by a.lookup_ms))::integer,
         round(percentile_cont(0.5) within group (order by a.first_word_ms))::integer, round(percentile_cont(0.95) within group (order by a.first_word_ms))::integer,
         round(percentile_cont(0.5) within group (order by a.total_ms))::integer, round(percentile_cont(0.95) within group (order by a.total_ms))::integer,
         round(avg(a.ai_steps), 1), round(avg(a.lookups), 1), round(avg(a.tries), 1), round(avg(a.tin))::integer, round(avg(a.tout))::integer,
         round((percentile_cont(0.5) within group (order by a.tout * 1000.0 / nullif(a.total_ms - a.first_word_ms, 0))
                filter (where a.ai_steps = 1 and a.tries = 1 and a.tout > 0 and a.total_ms > a.first_word_ms))::numeric, 1),
         (count(*) filter (where a.answered_from = 'ai'))::integer, (count(*) filter (where a.answered_from = 'small_ai'))::integer,
         (count(*) filter (where a.answered_from = 'saved_answer'))::integer
    from a having count(*) > 0;
end $$;

-- Saves one finished test run: the counts, and, when the questions are on the answer test list, how each one went.
create function horsegpt.answer_test_save_run(p_run jsonb, p_reason text, p_items jsonb default '[]'::jsonb)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_kind text := p_run ->> 'kind';
  v_at timestamptz := (p_run ->> 'ran_at')::timestamptz;
  v_right integer := (p_run ->> 'right')::integer;
  v_handed integer := (p_run ->> 'handed_on')::integer;
  v_unproven integer := (p_run ->> 'unproven')::integer;
  v_wrong integer := (p_run ->> 'wrong')::integer;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can save a test run' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) < coalesce(horsegpt.setting_int('audit_reason_min'), 1) then
    raise exception 'HG_REASON: write a reason' using errcode = '22023';
  end if;
  if num_nonnulls(v_kind, v_at, v_right, v_handed, v_unproven, v_wrong, p_run ->> 'model', p_run ->> 'code_version', p_run ->> 'test_set', p_run ->> 'real_ai') < 10
     or v_right + v_handed + v_unproven + v_wrong < 1 or v_at > now() + interval '1 minute' or btrim(p_run ->> 'model') = '' then
    raise exception 'HG_BAD_VALUE: that test run is missing something' using errcode = '22023';
  end if;
  insert into horsegpt.answer_test_runs (kind, model, code_version, test_set, real_ai, started_at, finished_at, passed, total, right_count, handed_on, unproven, wrong, notes, started_by)
  values (v_kind, left(btrim(p_run ->> 'model'), 120), lower(btrim(p_run ->> 'code_version')), btrim(p_run ->> 'test_set'), (p_run ->> 'real_ai')::boolean, v_at, v_at,
          v_right, v_right + v_handed + v_unproven + v_wrong, v_right, v_handed, v_unproven, v_wrong, left(p_run ->> 'notes', 2000), (select auth.uid()))
  returning id into v_id;
  if jsonb_array_length(coalesce(p_items, '[]'::jsonb)) > 0 then
    insert into horsegpt.answer_test_results (run_id, question_id, passed, verdict, model, ms)
    select v_id, i.question_id, i.verdict = 'right', i.verdict, left(btrim(p_run ->> 'model'), 120), i.ms
      from jsonb_to_recordset(p_items) as i(question_id bigint, verdict text, ms integer);
    if (select (count(*) filter (where x.verdict = 'right'), count(*) filter (where x.verdict = 'handed_on'), count(*) filter (where x.verdict = 'unproven'), count(*) filter (where x.verdict = 'wrong'))
          is distinct from (v_right::bigint, v_handed::bigint, v_unproven::bigint, v_wrong::bigint) from horsegpt.answer_test_results x where x.run_id = v_id) then
      raise exception 'HG_BAD_VALUE: the answers do not add up to the counts' using errcode = '22023';
    end if;
  end if;
  perform horsegpt.audit_write('answer_test.save_run', 'answer_test_run', v_id::text, null,
    jsonb_build_object('kind', v_kind, 'model', p_run ->> 'model', 'code_version', p_run ->> 'code_version', 'right', v_right, 'handed_on', v_handed, 'unproven', v_unproven, 'wrong', v_wrong), p_reason);
  return v_id;
end $$;

revoke all on function horsegpt.admin_ai_speed(integer, text), horsegpt.admin_ai_answers(integer), horsegpt.answer_test_save_run(jsonb, text, jsonb) from public, anon;
grant execute on function horsegpt.admin_ai_speed(integer, text), horsegpt.admin_ai_answers(integer), horsegpt.answer_test_save_run(jsonb, text, jsonb) to authenticated;

-- Puts the question limit back as it was and takes earned questions out.
drop trigger if exists question_log_uses_earned on horsegpt_lockbox.question_log;
drop trigger if exists answer_feedback_earns on horsegpt.answer_feedback;
drop trigger if exists animals_fact_earns on horsegpt.animals;
drop trigger if exists seat_contacts_tell on horsegpt_lockbox.seat_contacts;
CREATE OR REPLACE FUNCTION horsegpt.chat_quota()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_min int; v_day int; v_plan text; v_cap int; v_budget text;
        v_per_min int := horsegpt.setting_int('chat_per_minute_limit');
        v_safety int := horsegpt.setting_int('chat_daily_safety_limit');
begin
  if v_link is null then return 'signed_out'; end if;
  if v_per_min is null or v_safety is null then return 'busy'; end if;  -- a missing limit stops, never runs unlimited
  select count(*) filter (where q.asked_at > now() - interval '1 minute'), count(*)
    into v_min, v_day
    from horsegpt_lockbox.question_log q where q.link_id = v_link and q.asked_at > now() - interval '1 day';
  if v_min >= v_per_min then return 'minute'; end if;
  if v_day >= v_safety then return 'day'; end if;
  v_plan := coalesce(horsegpt.plan_of((select auth.uid())), 'free');
  if not horsegpt.chat_unlimited() then
    v_cap := horsegpt.plan_daily_cap(v_plan);
    if v_cap is null or v_day >= v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and v_plan = 'free') then return 'busy'; end if;
  return 'ok';
end $function$
;
drop function if exists horsegpt.my_trials();
drop function if exists horsegpt.my_earned_questions();
drop function if exists horsegpt._tell_seat_invite();
drop function if exists horsegpt._use_earned_question();
drop function if exists horsegpt._earn_from_fact();
drop function if exists horsegpt._earn_from_rating();
drop function if exists horsegpt._earn_questions(uuid, text, int);
delete from horsegpt.answer_reward_credits where status = 'awarded' and gap_key ~ '^(rating|fact):';
drop index if exists horsegpt.answer_reward_credits_once;
alter table horsegpt.answer_reward_credits drop column if exists used_at;
delete from horsegpt.feature_flags where key = 'earn_questions';
delete from horsegpt.setting_definitions where key like 'earn\_questions\_%';
delete from horsegpt.system_settings where key like 'earn\_questions\_%';

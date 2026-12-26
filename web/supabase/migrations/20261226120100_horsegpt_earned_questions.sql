-- Extra AI questions a member earns: for rating an answer, and for filling in a fact missing on their own horse. An earned question is used
-- only after the day's plan questions are gone. Also: a notice for somebody given a Business seat, and the free trial they can still take.
-- Undo: web/supabase/undo/UNDO_20261226120100_horsegpt_earned_questions.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('earn_questions_rating', '1'::jsonb, false, true, 'Extra AI questions for rating one answer. 0 stops it.', 'integer', 0, 20, null, false, 'Questions for rating an answer', 'Plans', 'questions'),
  ('earn_questions_fact', '1'::jsonb, false, true, 'Extra AI questions for filling in one missing fact on your own horse. 0 stops it.', 'integer', 0, 20, null, false, 'Questions for a horse fact', 'Plans', 'questions'),
  ('earn_questions_per_day', '5'::jsonb, false, true, 'The most extra questions one member can earn in a day.', 'integer', 0, 200, null, false, 'Earned questions a day', 'Plans', 'questions'),
  ('earn_questions_hold_max', '30'::jsonb, false, true, 'The most unused extra questions one member can hold.', 'integer', 0, 1000, null, false, 'Earned questions held', 'Plans', 'questions')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key like 'earn\_questions\_%'
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('earn_questions', true, false, 'Members earn extra AI questions by rating answers and filling in facts on their horses. Off: none are earned or used.')
on conflict (key) do nothing;

-- One row is one question. gap_key says what it was for, so the same thing never earns twice.
alter table horsegpt.answer_reward_credits add column if not exists used_at timestamptz;
create unique index if not exists answer_reward_credits_once on horsegpt.answer_reward_credits (user_id, gap_key);

create or replace function horsegpt._earn_questions(p_user uuid, p_for text, p_many int)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_left int; v_n int := 0;
begin
  if p_user is null or not horsegpt.flag_on('earn_questions') or not horsegpt.account_active(p_user) then return 0; end if;
  if exists (select 1 from horsegpt.answer_reward_credits c where c.user_id = p_user and c.gap_key = p_for || '#1') then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('earn_questions:' || p_user::text, 0));
  select least(coalesce(p_many, 0),
               horsegpt.setting_int('earn_questions_per_day', 5) - count(*) filter (where c.created_at >= horsegpt.quota_day_start()),
               horsegpt.setting_int('earn_questions_hold_max', 30) - count(*) filter (where c.used_at is null))
    into v_left from horsegpt.answer_reward_credits c where c.user_id = p_user and c.status = 'awarded';
  insert into horsegpt.answer_reward_credits (user_id, gap_key, credits, status)
  select p_user, p_for || '#' || g.n, 1, 'awarded' from generate_series(1, v_left) g(n) on conflict (user_id, gap_key) do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt._earn_from_rating()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt._earn_questions(new.giver, 'rating:' || new.message_id, horsegpt.setting_int('earn_questions_rating', 1));
  return null;
end $$;
create trigger answer_feedback_earns after insert on horsegpt.answer_feedback for each row execute function horsegpt._earn_from_rating();

create or replace function horsegpt._earn_from_fact()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_fact text;
begin
  if new.owner_id is distinct from (select auth.uid()) or new.owner_id is distinct from old.owner_id then return null; end if;
  foreach v_fact in array array['breed', 'color', 'foal_year', 'sire', 'dam', 'registry_ref', 'photo_path'] loop
    if nullif(btrim(coalesce(to_jsonb(old) ->> v_fact, '')), '') is null and nullif(btrim(coalesce(to_jsonb(new) ->> v_fact, '')), '') is not null then
      perform horsegpt._earn_questions(new.owner_id, 'fact:' || new.id || ':' || v_fact, horsegpt.setting_int('earn_questions_fact', 1));
    end if;
  end loop;
  return null;
end $$;
create trigger animals_fact_earns after update of breed, color, foal_year, sire, dam, registry_ref, photo_path on horsegpt.animals
  for each row when (old.* is distinct from new.*) execute function horsegpt._earn_from_fact();

create or replace function horsegpt.my_earned_questions()
returns table (on_now boolean, ready integer, earned_today integer, per_day integer, per_rating integer, per_fact integer)
language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('earn_questions'),
         count(c.id) filter (where c.used_at is null)::int, count(c.id) filter (where c.created_at >= horsegpt.quota_day_start())::int,
         horsegpt.setting_int('earn_questions_per_day', 5), horsegpt.setting_int('earn_questions_rating', 1), horsegpt.setting_int('earn_questions_fact', 1)
    from (select 1) one left join horsegpt.answer_reward_credits c on c.user_id = (select auth.uid()) and c.status = 'awarded'
   where horsegpt.is_member();
$$;

-- The same limit rule as before, with one change: past the plan's daily number, a member who holds an earned question may go on.
CREATE OR REPLACE FUNCTION horsegpt.chat_quota()
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_link uuid := horsegpt_lockbox.my_link(); v_min int; v_day int; v_plan text; v_cap int; v_budget text;
        v_per_min int := horsegpt.setting_int('chat_per_minute_limit');
        v_safety int := horsegpt.setting_int('chat_daily_safety_limit'); v_ready int; v_spent int;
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
    select count(*) filter (where c.used_at is null and horsegpt.flag_on('earn_questions')), count(*) filter (where c.used_at > now() - interval '1 day')
      into v_ready, v_spent from horsegpt.answer_reward_credits c where c.user_id = (select auth.uid()) and c.status = 'awarded';
    if v_cap is null or (v_day - v_spent >= v_cap and v_ready = 0) then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and v_plan = 'free') then return 'busy'; end if;
  return 'ok';
end $function$
;

-- A question past the plan's daily number uses up the oldest earned one.
create or replace function horsegpt._use_earned_question()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_cap int; v_day int; v_spent int;
begin
  select l.user_id into v_user from horsegpt_lockbox.links l where l.link_id = new.link_id;
  if v_user is null or exists (select 1 from horsegpt.admins a where a.user_id = v_user) then return null; end if;
  v_cap := horsegpt.plan_daily_cap(coalesce(horsegpt.plan_of(v_user), 'free'));
  select count(*) into v_day from horsegpt_lockbox.question_log q where q.link_id = new.link_id and q.asked_at > now() - interval '1 day';
  select count(*) into v_spent from horsegpt.answer_reward_credits c where c.user_id = v_user and c.used_at > now() - interval '1 day';
  if v_day - v_spent > v_cap then
    update horsegpt.answer_reward_credits set used_at = now()
     where id = (select c.id from horsegpt.answer_reward_credits c where c.user_id = v_user and c.status = 'awarded' and c.used_at is null order by c.created_at, c.id limit 1);
  end if;
  return null;
end $$;
create trigger question_log_uses_earned after insert on horsegpt_lockbox.question_log for each row execute function horsegpt._use_earned_question();

-- Somebody given a Business seat is told in the app, if they are a member already.
create or replace function horsegpt._tell_seat_invite()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.notify(u.id, 'account', 'seat_invite', 'You have a seat on a Business plan', 'Open Plans to take it.', '/plans/team', t.invited_by)
     from auth.users u join horsegpt.team_seats t on t.id = new.seat_id where lower(u.email) = lower(new.email);
  return null;
end $$;
create trigger seat_contacts_tell after insert on horsegpt_lockbox.seat_contacts for each row execute function horsegpt._tell_seat_invite();

-- The free trial days this member can still take, by plan. The same rule checkout uses.
create or replace function horsegpt.my_trials()
returns table (plan_slug text, trial_days integer)
language sql stable security definer set search_path = '' as $$
  select p.slug, p.trial_days from horsegpt.plans p
   where horsegpt.is_member() and p.active and p.trial_days > 0 and horsegpt.flag_on('free_trials')
     and not exists (select 1 from horsegpt_lockbox.billing_customers c where c.account_id = (select auth.uid()) and c.trial_used_at is not null)
     and not exists (select 1 from horsegpt.subscriptions s where s.beneficiary_id = (select auth.uid()) and s.trial_end is not null);
$$;

revoke all on function horsegpt._earn_questions(uuid, text, int), horsegpt._earn_from_rating(), horsegpt._earn_from_fact(), horsegpt._use_earned_question(), horsegpt._tell_seat_invite(),
  horsegpt.my_earned_questions(), horsegpt.my_trials() from public, anon, authenticated;
grant execute on function horsegpt.my_earned_questions(), horsegpt.my_trials() to authenticated;

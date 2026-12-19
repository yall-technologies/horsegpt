-- Page fixes from the owner's click-through (2026-12-16). Three small, safe changes. Not applied by the app.
--  1. Settings / Goals: tell the data API to reload its table list, so member_settings, goals and goal_logs (migration
--     20261216300000) are seen as "there" and saving works (a stale API list reads as "not switched on yet").
--  2. Coaching videos: the care-files bucket takes files up to 500 MB (was 25 MB). The project-wide upload limit
--     (Dashboard > Storage > Settings, or [storage] file_size_limit in config.toml) must be at least 500 MB too.
--  3. Free plan limit: a member with no plan row value counts as Free (3 questions a day); paid plans with no number in
--     plan_limits use the number in plan_features (chat_questions). Admins skip the plan limit on purpose (the per-minute
--     and per-day safety limits still apply), and chat_unlimited() tells the app so it can show "admin: no limit".
begin;

notify pgrst, 'reload schema';

update storage.buckets set file_size_limit = 524288000 where id = 'care-files';

create or replace function horsegpt.chat_unlimited()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.admins a where a.user_id = (select auth.uid()));
$$;
revoke all on function horsegpt.chat_unlimited() from public, anon;
grant execute on function horsegpt.chat_unlimited() to authenticated;

-- The plan's daily number: plan_limits first, else the plan's chat_questions in plan_features. NULL = no cap.
create or replace function horsegpt.plan_daily_cap(p_plan text)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select pl.daily_questions from horsegpt.plan_limits pl where pl.plan_code = p_plan),
    (select f.limit_value from horsegpt.plan_features f
      where f.plan_slug = p_plan and f.feature_key = 'chat_questions' and f.included));
$$;
revoke all on function horsegpt.plan_daily_cap(text) from public, anon;
grant execute on function horsegpt.plan_daily_cap(text) to authenticated;

create or replace function horsegpt.chat_quota()
returns text language plpgsql stable security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link(); v_min int; v_day int; v_plan text; v_cap int; v_budget text;
begin
  if v_link is null then return 'signed_out'; end if;
  select count(*) filter (where q.asked_at > now() - interval '1 minute'), count(*)
    into v_min, v_day
    from horsegpt_lockbox.question_log q where q.link_id = v_link and q.asked_at > now() - interval '1 day';
  if v_min >= 10 then return 'minute'; end if;
  if v_day >= 200 then return 'day'; end if;
  v_plan := coalesce(horsegpt.plan_of((select auth.uid())), 'free');
  if not horsegpt.chat_unlimited() then
    v_cap := horsegpt.plan_daily_cap(v_plan);
    if v_cap is not null and v_day >= v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and v_plan = 'free') then return 'busy'; end if;
  return 'ok';
end $$;

create or replace function horsegpt.chat_limits()
returns table (state text, plan_code text, plan_label text, daily_limit int, used_today int, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select horsegpt.chat_quota(), coalesce(a.plan_code, 'free'), coalesce(pl.label, 'Free'),
         coalesce(horsegpt.plan_daily_cap(coalesce(a.plan_code, 'free')), 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = coalesce(a.plan_code, 'free')
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

commit;

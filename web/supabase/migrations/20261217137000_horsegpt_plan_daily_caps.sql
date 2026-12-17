-- Plan daily AI caps (Kinnon's numbers, Dec 16): free 3, starter 30, plus 100, pro 300, max 600, business 100 per seat.
-- Agent actions now count a member with no plan as Free and let admins skip the cap, same as chat_quota().
-- Undo: supabase/undo/UNDO_20261217137000_horsegpt_plan_daily_caps.sql
update horsegpt.plan_limits pl set daily_questions = v.n
  from (values ('free', 3), ('starter', 30), ('plus', 100), ('pro', 300), ('max', 600), ('business', 100)) v(code, n)
 where pl.plan_code = v.code;

create or replace function horsegpt.agent_context()
returns table (age_group text, plan_code text, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select
    case when a.adult_on is not null and a.adult_on > current_date + interval '5 years' then 'under_13'
         else horsegpt.member_age_group(a.user_id) end,
    coalesce(a.plan_code, 'free'),
    case when horsegpt.chat_unlimited() then 100000
         else coalesce(horsegpt.plan_daily_cap(coalesce(a.plan_code, 'free')), 3) end,
    (select count(*)::int from horsegpt_lockbox.question_log q
      where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
    + (select count(*)::int from horsegpt.agent_actions x
      where x.user_id = a.user_id and x.status in ('done', 'undone') and coalesce(x.decided_at, x.created_at) > now() - interval '1 day')
  from horsegpt.accounts a
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;
revoke all on function horsegpt.agent_context() from public, anon;
grant execute on function horsegpt.agent_context() to authenticated;

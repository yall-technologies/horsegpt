-- Undo 20261217137000: paid plans back to no cap (NULL); agent_context back to its 20261217120000 body.
update horsegpt.plan_limits set daily_questions = null where plan_code in ('starter', 'plus', 'pro', 'max', 'business');
create or replace function horsegpt.agent_context()
returns table (age_group text, plan_code text, daily_limit int, used_today int)
language sql stable security definer set search_path = '' as $$
  select
    case when a.adult_on is not null and a.adult_on > current_date + interval '5 years' then 'under_13'
         else horsegpt.member_age_group(a.user_id) end,
    a.plan_code,
    coalesce(pl.daily_questions, 200),
    (select count(*)::int from horsegpt_lockbox.question_log q
      where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
    + (select count(*)::int from horsegpt.agent_actions x
      where x.user_id = a.user_id and x.status in ('done', 'undone') and coalesce(x.decided_at, x.created_at) > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = a.plan_code
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;
revoke all on function horsegpt.agent_context() from public, anon;
grant execute on function horsegpt.agent_context() to authenticated;

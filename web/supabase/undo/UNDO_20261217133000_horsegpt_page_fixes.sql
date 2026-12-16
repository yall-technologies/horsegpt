-- Undo for 20261217130000_horsegpt_page_fixes.sql. Puts the care-files limit back to 25 MB (videos already over 25 MB
-- stay where they are) and puts chat_quota()/chat_limits() back as in 20261216100000 (a member with no plan then has
-- no daily cap again). The API table reload has nothing to undo.
begin;
update storage.buckets set file_size_limit = 26214400 where id = 'care-files';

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
  v_plan := horsegpt.plan_of((select auth.uid()));
  if v_plan is not null then
    select pl.daily_questions into v_cap from horsegpt.plan_limits pl where pl.plan_code = v_plan;
    if v_cap is not null and v_day >= v_cap then return 'plan'; end if;
  end if;
  v_budget := horsegpt.ai_budget_state();
  if v_budget = 'busy' or (v_budget = 'free_stopped' and coalesce(v_plan, 'free') = 'free') then return 'busy'; end if;
  return 'ok';
end $$;

create or replace function horsegpt.chat_limits()
returns table (state text, plan_code text, plan_label text, daily_limit int, used_today int, resets_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select horsegpt.chat_quota(), a.plan_code, pl.label, coalesce(pl.daily_questions, 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from horsegpt.accounts a left join horsegpt.plan_limits pl on pl.plan_code = a.plan_code
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

drop function if exists horsegpt.chat_unlimited();
drop function if exists horsegpt.plan_daily_cap(text);
delete from supabase_migrations.schema_migrations where version = '20261217130000';
commit;

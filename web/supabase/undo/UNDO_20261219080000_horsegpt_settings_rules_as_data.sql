-- Undo 20261219080000 (settings rules as data). Puts back every body exactly as the earlier files left it.
begin;
drop trigger if exists system_settings_check on horsegpt.system_settings;
drop trigger if exists plans_mirror_daily_cap on horsegpt.plans;
drop function if exists horsegpt.plans_mirror_daily_cap();
create or replace function horsegpt.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.system_settings%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change settings' using errcode = '42501'; end if;
  select * into s from horsegpt.system_settings where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such setting' using errcode = '22023'; end if;
  if s.owner_only and not horsegpt.is_owner() then raise exception 'Only the Owner can change this setting' using errcode = '42501'; end if;
  if p_key in ('grace_days', 'helper_default_refund_limit_cents')
     and (jsonb_typeof(p_value) <> 'number' or (p_value #>> '{}')::numeric < 0) then
    raise exception 'HG_BAD_VALUE: a number of 0 or more' using errcode = '22023';
  end if;
  if p_key = 'quota_timezone' then
    if jsonb_typeof(p_value) <> 'string' or not exists (select 1 from pg_catalog.pg_timezone_names t where t.name = p_value #>> '{}') then
      raise exception 'HG_BAD_VALUE: unknown time zone' using errcode = '22023';
    end if;
  end if;
  if p_key = 'site_banner' and not (jsonb_typeof(p_value) = 'null'
       or (jsonb_typeof(p_value) = 'string' and char_length(p_value #>> '{}') <= 280)) then
    raise exception 'HG_BAD_VALUE: banner text up to 280 characters' using errcode = '22023';
  end if;
  update horsegpt.system_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform horsegpt.audit_write('setting.update', 'setting', p_key, jsonb_build_object('value', s.value),
                               jsonb_build_object('value', p_value), p_reason);
end $$;


create or replace function horsegpt.plan_daily_cap(p_plan text)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select pl.daily_questions from horsegpt.plan_limits pl where pl.plan_code = p_plan),
    (select f.limit_value from horsegpt.plan_features f
      where f.plan_slug = p_plan and f.feature_key = 'chat_questions' and f.included));
$$;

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
 returns table(state text, plan_code text, plan_label text, daily_limit integer, used_today integer, resets_at timestamp with time zone)
 language sql stable security definer set search_path to ''
as $function$
  with me as (select a.user_id, horsegpt.plan_of(a.user_id) as plan from horsegpt.accounts a
              where a.user_id = (select auth.uid()) and horsegpt.is_member())
  select horsegpt.chat_quota(), me.plan, coalesce(pl.label, 'Free'),
         coalesce(horsegpt.plan_daily_cap(me.plan), 200),
         (select count(*)::int from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day'),
         (select min(q.asked_at) + interval '1 day' from horsegpt_lockbox.question_log q
           where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
  from me left join horsegpt.plan_limits pl on pl.plan_code = me.plan;
$function$;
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

-- The two old copies of each plan's daily number, as 20261217137000 and 20261217080000 left them.
update horsegpt.plan_limits pl set daily_questions = v.n
  from (values ('free', 3), ('starter', 30), ('plus', 100), ('pro', 300), ('max', 600), ('business', 100)) v(code, n)
 where pl.plan_code = v.code;
update horsegpt.plan_features pf set limit_value = v.n
  from (values ('free', 3), ('starter', 30), ('plus', 100), ('pro', 300), ('max', 600), ('business', 100)) v(code, n)
 where pf.plan_slug = v.code and pf.feature_key = 'chat_questions';
comment on column horsegpt.plan_limits.daily_questions is null;

delete from horsegpt.system_settings where key in ('chat_per_minute_limit', 'chat_daily_safety_limit');
drop function if exists horsegpt.setting_int(text);
drop function if exists horsegpt.system_settings_check();
drop function if exists horsegpt.setting_problem(text, numeric, numeric, int, boolean, jsonb);
alter table horsegpt.system_settings
  drop constraint if exists system_settings_range_ok,
  drop column if exists value_kind, drop column if exists min_value, drop column if exists max_value,
  drop column if exists max_length, drop column if exists nullable, drop column if exists label,
  drop column if exists category, drop column if exists unit;
commit;

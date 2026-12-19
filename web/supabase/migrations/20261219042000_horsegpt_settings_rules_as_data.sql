-- Settings rules as data (Phase 2, Dec 19). NOT APPLIED: waits for Kinnon's go by name, shown with its undo first.
-- Kinnon (Dec 19): "nothing hard-coded" = limits he changes himself on the admin panel, not by recoding.
--  1. Every setting carries its own rule in its row: kind (integer, number, boolean, text, timezone, json),
--     lowest, highest, longest text, may-be-empty, plus a plain label, group and unit for the admin screen.
--     One check (setting_problem) reads those rules, and a trigger runs it on every write, so no setting can be
--     saved outside its rule, whoever writes it. admin_set_setting loses its per-key hard-coded checks.
--  2. The chat's two safety limits move out of chat_quota() into settings:
--     chat_per_minute_limit (was 10) and chat_daily_safety_limit (was 200). agent_context() uses the same one.
--  3. horsegpt.plans.daily_cap becomes the only home of each plan's daily question limit (admins already edit it with
--     admin_update_plan). plan_daily_cap() reads only that; the two old copies (plan_limits.daily_questions and the
--     chat_questions numbers in plan_features) become mirrors a trigger keeps equal to it. The $500 cap (ai_budget_state) is untouched.
-- Undo: supabase/undo/UNDO_20261219042000_horsegpt_settings_rules_as_data.sql
begin;

-- 1. Rules live in the row.
alter table horsegpt.system_settings
  add column value_kind text not null default 'json'
    check (value_kind in ('integer', 'number', 'boolean', 'text', 'timezone', 'json')),
  add column min_value numeric,
  add column max_value numeric,
  add column max_length int check (max_length is null or max_length between 1 and 10000),
  add column nullable boolean not null default false,
  add column label text check (label is null or char_length(label) between 2 and 80),
  add column category text not null default 'General' check (char_length(category) between 2 and 40),
  add column unit text check (unit is null or char_length(unit) between 1 and 20),
  add constraint system_settings_range_ok check (min_value is null or max_value is null or min_value <= max_value);

-- The one check. Returns NULL when the value fits its rule, else the plain reason.
create or replace function horsegpt.setting_problem(
  p_kind text, p_min numeric, p_max numeric, p_max_length int, p_nullable boolean, p_value jsonb)
returns text language plpgsql immutable set search_path = '' as $$
declare n numeric; t text := jsonb_typeof(p_value);
begin
  if t = 'null' then return case when p_nullable then null else 'a value is needed' end; end if;
  if p_kind in ('integer', 'number') then
    if t <> 'number' then return 'a number'; end if;
    n := (p_value #>> '{}')::numeric;
    if p_kind = 'integer' and n <> trunc(n) then return 'a whole number'; end if;
    if (p_min is not null and n < p_min) or (p_max is not null and n > p_max) then
      return format('a number from %s to %s', coalesce(p_min::text, 'any'), coalesce(p_max::text, 'any'));
    end if;
  elsif p_kind = 'boolean' then
    if t <> 'boolean' then return 'on or off'; end if;
  elsif p_kind in ('text', 'timezone') then
    if t <> 'string' then return 'text'; end if;
    if p_max_length is not null and char_length(p_value #>> '{}') > p_max_length then
      return format('text up to %s characters', p_max_length);
    end if;
    if p_kind = 'timezone' and not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_value #>> '{}') then
      return 'unknown time zone';
    end if;
  end if;
  return null;
end $$;
revoke all on function horsegpt.setting_problem(text, numeric, numeric, int, boolean, jsonb) from public, anon;

create or replace function horsegpt.system_settings_check()
returns trigger language plpgsql set search_path = '' as $$
declare why text := horsegpt.setting_problem(new.value_kind, new.min_value, new.max_value, new.max_length, new.nullable, new.value);
begin
  if why is not null then raise exception 'HG_BAD_VALUE: % (%)', why, new.key using errcode = '22023'; end if;
  return new;
end $$;
revoke all on function horsegpt.system_settings_check() from public, anon, authenticated;

-- Rules for the settings that exist today (ranges are picks; each one is one row to change, no recode).
update horsegpt.system_settings s set value_kind = r.kind, min_value = r.lo, max_value = r.hi, max_length = r.len,
       nullable = r.nul, label = r.label, category = r.cat, unit = r.unit
from (values
  ('grace_days', 'integer', 0, 60, null::int, false, 'Grace days after a failed renewal', 'Plans and billing', 'days'),
  ('quota_timezone', 'timezone', null, null, 64, false, 'Time zone where daily limits reset', 'AI chat', null),
  ('renewal_terms_version', 'text', null, null, 60, false, 'Renewal terms version', 'Plans and billing', null),
  ('site_banner', 'text', null, null, 280, true, 'Site banner (empty hides it)', 'Site', null),
  ('brand_draft', 'json', null, null, null, false, 'Brand draft', 'Site', null),
  ('brand', 'json', null, null, null, false, 'Published brand', 'Site', null),
  ('helper_default_refund_limit_cents', 'integer', 0, 100000000, null, false, 'Default Helper refund limit', 'Support', 'cents'),
  ('research_cost_per_search_usd', 'number', 0, 10, null, false, 'Cost of one web search', 'AI chat', 'USD'),
  ('featured_ad_prices', 'json', null, null, null, false, 'Featured ad prices', 'Marketplace', null),
  ('ai_training_teens', 'boolean', null, null, null, false, 'Teen uploads help train the AI (scrubbed)', 'AI training', null),
  ('inviter_reactivate_days', 'integer', 0, 3650, null, false, 'Days a deleted inviter can come back', 'Invites', 'days'),
  ('learn_affiliate_pool_bps', 'integer', 0, 10000, null, false, 'Learn affiliate pool', 'Learn', 'bps'),
  ('learn_affiliate_tier_bps', 'json', null, null, null, false, 'Learn affiliate tiers', 'Learn', null),
  ('learn_earnings_hold_days', 'integer', 0, 365, null, false, 'Creator earnings hold', 'Learn', 'days'),
  ('learn_platform_fee_bps', 'integer', 0, 10000, null, false, 'Learn platform fee', 'Learn', 'bps')
) r(key, kind, lo, hi, len, nul, label, cat, unit)
where s.key = r.key;

-- 2. The chat's safety limits, as settings (same numbers as today).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('chat_per_minute_limit', '10'::jsonb, false, true, 'Questions one member can send in one minute, on every plan.',
   'integer', 1, 1000, 'Questions a minute (everyone)', 'AI chat', 'a minute'),
  ('chat_daily_safety_limit', '200'::jsonb, false, true, 'Safety ceiling on questions in 24 hours, on every plan and for admins.',
   'integer', 1, 100000, 'Safety ceiling a day (everyone)', 'AI chat', 'a day')
on conflict (key) do nothing;

-- Every row already saved must fit its new rule, or nothing here is applied.
do $$ declare bad text; begin
  select string_agg(s.key, ', ') into bad from horsegpt.system_settings s
   where horsegpt.setting_problem(s.value_kind, s.min_value, s.max_value, s.max_length, s.nullable, s.value) is not null;
  if bad is not null then raise exception 'Settings outside their new rule: %', bad; end if;
end $$;

create trigger system_settings_check before insert or update on horsegpt.system_settings
  for each row execute function horsegpt.system_settings_check();

-- One reader for whole-number settings. NULL if the row is missing (callers then stop, never run unlimited).
create or replace function horsegpt.setting_int(p_key text)
returns int language sql stable security definer set search_path = '' as $$
  select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = p_key and s.value_kind = 'integer';
$$;
-- Server side only: its one caller is the circuit breaker (a definer function that runs as the owner). Members and
-- signed-in people cannot call it, so no setting value is readable through it (admin-only settings included).
revoke all on function horsegpt.setting_int(text) from public, anon, authenticated;
grant execute on function horsegpt.setting_int(text) to service_role;

-- The setter: who may change it, then the row's own rule (the trigger), then the audit log.
create or replace function horsegpt.admin_set_setting(p_key text, p_value jsonb, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare s horsegpt.system_settings%rowtype;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change settings' using errcode = '42501'; end if;
  select * into s from horsegpt.system_settings where key = p_key for update;
  if not found then raise exception 'HG_NOT_FOUND: no such setting' using errcode = '22023'; end if;
  if s.owner_only and not horsegpt.is_owner() then raise exception 'Only the Owner can change this setting' using errcode = '42501'; end if;
  update horsegpt.system_settings set value = p_value, updated_by = (select auth.uid()), updated_at = now() where key = p_key;
  perform horsegpt.audit_write('setting.update', 'setting', p_key, jsonb_build_object('value', s.value),
                               jsonb_build_object('value', p_value), p_reason);
end $$;

-- 3. plans.daily_cap is the only home of a plan's daily question limit.
create or replace function horsegpt.plan_daily_cap(p_plan text)
returns int language sql stable security definer set search_path = '' as $$
  select p.daily_cap from horsegpt.plans p where p.slug = coalesce(p_plan, 'free');
$$;
-- The two old copies become mirrors that follow plans.daily_cap by themselves, so they can never drift.
create or replace function horsegpt.plans_mirror_daily_cap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.plan_features f set limit_value = new.daily_cap
   where f.plan_slug = new.slug and f.feature_key = 'chat_questions' and f.limit_value is distinct from new.daily_cap;
  update horsegpt.plan_limits l set daily_questions = nullif(new.daily_cap, 0)
   where l.plan_code = new.slug and l.daily_questions is distinct from nullif(new.daily_cap, 0);
  return new;
end $$;
revoke all on function horsegpt.plans_mirror_daily_cap() from public, anon, authenticated;
create trigger plans_mirror_daily_cap after insert or update of daily_cap on horsegpt.plans
  for each row execute function horsegpt.plans_mirror_daily_cap();
update horsegpt.plans set daily_cap = daily_cap;  -- line the mirrors up once
comment on column horsegpt.plan_limits.daily_questions is 'Mirror of horsegpt.plans.daily_cap (trigger). Change it there.';

create or replace function horsegpt.chat_quota()
returns text language plpgsql stable security definer set search_path = '' as $$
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
end $$;

create or replace function horsegpt.chat_limits()
 returns table(state text, plan_code text, plan_label text, daily_limit integer, used_today integer, resets_at timestamp with time zone)
 language sql stable security definer set search_path to ''
as $function$
  with me as (select a.user_id, horsegpt.plan_of(a.user_id) as plan from horsegpt.accounts a
              where a.user_id = (select auth.uid()) and horsegpt.is_member())
  select horsegpt.chat_quota(), me.plan, coalesce(pl.label, 'Free'),
         case when horsegpt.chat_unlimited() then horsegpt.setting_int('chat_daily_safety_limit')
              else horsegpt.plan_daily_cap(me.plan) end,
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
    horsegpt.plan_of(a.user_id),
    case when horsegpt.chat_unlimited() then horsegpt.setting_int('chat_daily_safety_limit')
         else horsegpt.plan_daily_cap(horsegpt.plan_of(a.user_id)) end,
    (select count(*)::int from horsegpt_lockbox.question_log q
      where q.link_id = horsegpt_lockbox.my_link() and q.asked_at > now() - interval '1 day')
    + (select count(*)::int from horsegpt.agent_actions x
      where x.user_id = a.user_id and x.status in ('done', 'undone') and coalesce(x.decided_at, x.created_at) > now() - interval '1 day')
  from horsegpt.accounts a
  where a.user_id = (select auth.uid()) and horsegpt.is_member();
$$;

commit;

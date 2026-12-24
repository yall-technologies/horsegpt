-- What a member costs and brings in each month, by plan (SAAS-058). Admins read totals only: it never says who.
-- Plan prices, members, card fees and AI use come from records the app already keeps. Bills the app can't see are typed in Admin settings.
-- Adds three settings and one function. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224193000_horsegpt_member_cost.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('monthly_hosting_cost_usd', 'null'::jsonb, false, false, 'What the website, database and file storage cost a month, from their bills. Empty means not counted yet.', 'number', 0, 1000000, null, true, 'Hosting bill a month', 'Costs', 'US dollars'),
  ('monthly_text_cost_usd', 'null'::jsonb, false, false, 'What text messages and email cost a month, from their bills. Empty means not counted yet.', 'number', 0, 1000000, null, true, 'Texts and email bill a month', 'Costs', 'US dollars'),
  ('monthly_other_cost_usd', 'null'::jsonb, false, false, 'Any other monthly cost of running the app. Empty means not counted yet.', 'number', 0, 1000000, null, true, 'Other running costs a month', 'Costs', 'US dollars')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('monthly_hosting_cost_usd', 'monthly_text_cost_usd', 'monthly_other_cost_usd')
on conflict (key) do nothing;

-- Members, a month of plan money and the last 30 days of AI cost, by the plan each member is on now. The card fee is the share
-- really kept from plan payments in the last year, null until there has been one.
create or replace function horsegpt.admin_member_cost()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_out jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  with counts as materialized (
    select * from horsegpt.admin_plan_counts()
  ), used as materialized (
    select u.user_id, sum(u.cost_usd) * 100 as cents, count(*) as calls,
           count(*) filter (where u.cost_usd = 0 and u.input_tokens + u.output_tokens > 0) as unpriced
      from horsegpt.ai_usage u where u.created_at > now() - interval '30 days' group by u.user_id
  ), ai as (
    select case when a.user_id is null then null else (select b.plan_slug from horsegpt.billing_plan_of(a.user_id) b) end as plan_slug,
           sum(u.cents) as cents, sum(u.calls) as calls, sum(u.unpriced) as unpriced
      from used u left join horsegpt.accounts a on a.user_id = u.user_id and a.status = 'active' group by 1
  )
  select jsonb_build_object(
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'name', p.name, 'members', c.members, 'paying', c.active,
          'money_cents', c.mrr_cents, 'ai_cents', round(coalesce(ai.cents, 0), 4), 'ai_calls', coalesce(ai.calls, 0)) order by p.sort), '[]')
        from horsegpt.plans p join counts c on c.plan_slug = p.slug left join ai on ai.plan_slug = p.slug),
    'no_member_ai_cents', (select round(coalesce(sum(ai.cents), 0), 4) from ai where ai.plan_slug is null),
    'unpriced_calls', (select coalesce(sum(ai.unpriced), 0) from ai),
    'card_fee_share', (select round(sum(r.fee_cents)::numeric / nullif(sum(r.gross_cents), 0), 6) from horsegpt.admin_revenue_daily(current_date - 365, current_date) r),
    'bills', jsonb_build_object('hosting', horsegpt.setting('monthly_hosting_cost_usd'), 'texts', horsegpt.setting('monthly_text_cost_usd'), 'other', horsegpt.setting('monthly_other_cost_usd'))
  ) into v_out;
  return v_out;
end $$;
revoke all on function horsegpt.admin_member_cost() from public, anon, authenticated;
grant execute on function horsegpt.admin_member_cost() to authenticated;

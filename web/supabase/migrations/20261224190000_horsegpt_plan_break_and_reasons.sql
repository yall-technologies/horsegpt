-- Take a break from a paid plan, and say why when cancelling (SAAS-139).
-- A break stops Stripe charging after the time already paid for. The member drops to Free for the break, then the plan and its
-- normal bill come back. Nothing here charges a card: the server calls Stripe, then saves what Stripe answered.
-- Undo: supabase/undo/UNDO_20261224190000_horsegpt_plan_break_and_reasons.sql

alter table horsegpt.subscriptions
  add column if not exists pause_from timestamptz,
  add column if not exists pause_until timestamptz,
  add column if not exists cancel_reason text check (char_length(cancel_reason) <= 40),
  add column if not exists cancel_comment text check (char_length(cancel_comment) <= 1000),
  add column if not exists stripe_state_at bigint not null default 0;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('cancel_reasons', '"too_expensive,unused,missing_features,too_complex,switched_service,customer_service,low_quality,other"'::jsonb, false, false,
   'Reasons a member can pick when cancelling a plan, in order, separated by commas. Stripe accepts only these eight: too_expensive, unused, missing_features, too_complex, switched_service, customer_service, low_quality, other.',
   'text', null, null, 200, false, 'Cancel reasons', 'Plans', null),
  ('plan_break_months', '"1,2,3"'::jsonb, false, false,
   'How many months a member on a monthly plan can pause it for, separated by commas. Empty turns breaks off.',
   'text', null, null, 40, false, 'Plan break lengths', 'Plans', 'months')
on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'plans-billing', s.category, s.value_kind, jsonb_build_object('max_length', s.max_length), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('cancel_reasons', 'plan_break_months')
on conflict (key) do nothing;

create or replace function horsegpt.on_plan_break(p_from timestamptz, p_until timestamptz)
returns boolean language sql stable set search_path = '' as $$
  select coalesce(now() >= p_from and now() < p_until, false);
$$;

-- A comma list setting as text, spaces ignored. Missing or empty gives an empty list.
create or replace function horsegpt.setting_list(p_key text)
returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(btrim(x) order by n) filter (where btrim(x) <> ''), '{}')
  from unnest(string_to_array(coalesce(horsegpt.setting(p_key) #>> '{}', ''), ',')) with ordinality u(x, n);
$$;

create or replace function horsegpt.plan_break_choices()
returns integer[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct x::int order by x::int), '{}')
  from unnest(horsegpt.setting_list('plan_break_months')) x where x ~ '^[1-9][0-9]?$';
$$;

-- What the payer can do with their plan now. No row: they pay for nothing.
create or replace function horsegpt.my_plan_change()
returns table (plan_name text, status text, reasons text[], break_months integer[], ends_at timestamptz, cancelling boolean,
               pause_from timestamptz, pause_until timestamptz, on_break boolean)
language sql stable security definer set search_path = '' as $$
  select p.name, s.status, horsegpt.setting_list('cancel_reasons'),
         case when s.status = 'active' and s.billing_interval = 'month' and not s.cancel_at_period_end and s.cancel_at is null
               and s.pause_until is null and s.current_period_end > now() then horsegpt.plan_break_choices() else '{}'::int[] end,
         coalesce(s.cancel_at, s.current_period_end), s.cancel_at_period_end or s.cancel_at is not null,
         s.pause_from, s.pause_until, horsegpt.on_plan_break(s.pause_from, s.pause_until)
  from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug
  where horsegpt.is_member() and s.account_id = (select auth.uid()) and s.status in ('active', 'trialing', 'past_due')
  order by s.created_at desc limit 1;
$$;

-- Same door as the one-click cancel, with the reason. The comment stays here; only the reason goes to Stripe.
create or replace function horsegpt.billing_request_cancel(p_reason text, p_comment text)
returns table (subscription_id uuid, stripe_subscription_id text)
language plpgsql security definer set search_path = '' as $$
begin
  if p_reason is not null and not (p_reason = any (horsegpt.setting_list('cancel_reasons'))) then
    raise exception 'HG_BAD_REASON: pick a reason from the list' using errcode = '22023';
  end if;
  if char_length(p_comment) > 1000 then raise exception 'HG_TOO_LONG: keep your note under 1,000 letters' using errcode = '22023'; end if;
  return query
    with c as (select * from horsegpt.billing_request_cancel())
    select c.subscription_id, c.stripe_subscription_id from c;
  update horsegpt.subscriptions s set cancel_reason = p_reason, cancel_comment = nullif(btrim(p_comment), '')
   where s.account_id = (select auth.uid()) and s.status in ('active', 'trialing', 'past_due');
end $$;

-- Starts a break of p_months, or ends one when p_months is 0. Returns what the server must send Stripe; saves nothing itself.
-- resumes_at sits one hour before the bill it must bring back. Null means stop the break now.
create or replace function horsegpt.billing_request_break(p_months integer)
returns table (stripe_subscription_id text, resumes_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare s horsegpt.subscriptions%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into s from horsegpt.subscriptions x
   where x.account_id = (select auth.uid()) and x.status in ('active', 'past_due') order by x.created_at desc limit 1 for update;
  if s.id is null then raise exception 'HG_NO_PLAN: you have no paid plan to pause' using errcode = '22023'; end if;
  if p_months = 0 then
    if s.pause_until is null then raise exception 'HG_NO_BREAK: your plan is not on a break' using errcode = '22023'; end if;
    -- Already in the break: this month was not paid for, so the plan comes back with the next bill, never for free.
    return query select s.stripe_subscription_id,
      case when horsegpt.on_plan_break(s.pause_from, s.pause_until) and s.current_period_end - interval '1 hour' > now()
           then least(s.current_period_end - interval '1 hour', s.pause_until) end;
    return;
  end if;
  if not (coalesce(p_months, -1) = any (horsegpt.plan_break_choices())) then
    raise exception 'HG_BAD_BREAK: pick a break length from the list' using errcode = '22023';
  end if;
  if s.status <> 'active' then raise exception 'HG_UNPAID: pay the open bill before taking a break' using errcode = '22023'; end if;
  if s.billing_interval <> 'month' then raise exception 'HG_YEARLY: only monthly plans can take a break' using errcode = '22023'; end if;
  if s.cancel_at_period_end or s.cancel_at is not null then raise exception 'HG_CANCELLING: keep your plan first, then take a break' using errcode = '22023'; end if;
  if s.pause_until is not null then raise exception 'HG_ON_BREAK: your plan already has a break' using errcode = '22023'; end if;
  if s.current_period_end is null or s.current_period_end <= now() then
    raise exception 'HG_RENEWING: your plan is renewing, try again in an hour' using errcode = '22023';
  end if;
  return query select s.stripe_subscription_id, s.current_period_end + make_interval(months => p_months) - interval '1 hour';
end $$;

-- Saves the break and cancel state from Stripe's own copy of a subscription: its answer to us, or a webhook event.
create or replace function horsegpt.svc_subscription_state(p_sub jsonb, p_at bigint)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_pause jsonb := nullif(p_sub -> 'pause_collection', 'null'::jsonb);
  v_until timestamptz;
begin
  if v_pause ->> 'behavior' = 'void' then
    v_until := coalesce(to_timestamp((v_pause ->> 'resumes_at')::bigint), 'infinity'::timestamptz);
  end if;
  update horsegpt.subscriptions s
     set pause_from = case when v_until is not null then coalesce(s.pause_from, s.current_period_end, now()) end,
         pause_until = v_until,
         cancel_at_period_end = coalesce((p_sub ->> 'cancel_at_period_end')::boolean, s.cancel_at_period_end),
         cancel_at = to_timestamp((p_sub ->> 'cancel_at')::bigint),
         cancel_reason = case when coalesce((p_sub ->> 'cancel_at_period_end')::boolean, false) or p_sub ->> 'cancel_at' is not null
                                or p_sub ->> 'status' = 'canceled'
                              then coalesce(p_sub #>> '{cancellation_details,feedback}', s.cancel_reason) end,
         cancel_comment = case when coalesce((p_sub ->> 'cancel_at_period_end')::boolean, false) or p_sub ->> 'cancel_at' is not null
                                 or p_sub ->> 'status' = 'canceled'
                               then coalesce(s.cancel_comment, left(p_sub #>> '{cancellation_details,comment}', 1000)) end,
         stripe_state_at = p_at
   where s.stripe_subscription_id = p_sub ->> 'id' and s.stripe_state_at <= p_at;
  return found;
end $$;

-- For Admin, Plans: why people cancelled, newest notes first. Counts everyone who picked a reason and has not taken it back.
create or replace function horsegpt.admin_cancel_reasons(p_days integer)
returns table (reason text, people integer, notes text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    select coalesce(s.cancel_reason, 'not_given'), count(*)::int,
           coalesce((array_agg(s.cancel_comment order by s.cancel_requested_at desc nulls last) filter (where s.cancel_comment is not null))[1:5], '{}')
    from horsegpt.subscriptions s
    where (s.cancel_at_period_end or s.cancel_at is not null or s.status = 'canceled')
      and s.cancel_method is distinct from 'payment_failed'
      and coalesce(s.cancel_requested_at, s.canceled_at, s.updated_at) > now() - make_interval(days => p_days)
    group by 1 order by 2 desc, 1;
end $$;

-- The two places that decide who has a plan and what it earns now leave out plans on a break. Nothing else in them changed.
CREATE OR REPLACE FUNCTION horsegpt.billing_plan_of(p_user uuid)
 RETURNS TABLE(plan_slug text, source text, subscription_id uuid)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select x.plan_slug, x.source, x.subscription_id from (
    select s.plan_slug, 'subscription'::text as source, s.id as subscription_id, p.sort
    from horsegpt.subscriptions s join horsegpt.plans p on p.slug = s.plan_slug
    where s.beneficiary_id = p_user and horsegpt.sub_entitled(s.status, s.grace_until)
      and not horsegpt.on_plan_break(s.pause_from, s.pause_until)
    union all
    select s.plan_slug, 'seat', s.id, p.sort
    from horsegpt.team_seats t join horsegpt.subscriptions s on s.id = t.subscription_id
    join horsegpt.plans p on p.slug = s.plan_slug
    where t.user_id = p_user and t.removed_at is null and t.accepted_at is not null
      and horsegpt.sub_entitled(s.status, s.grace_until)
      and not horsegpt.on_plan_break(s.pause_from, s.pause_until)
    union all
    select g.plan_slug, 'grant', null::uuid, p.sort
    from horsegpt.plan_grants g join horsegpt.plans p on p.slug = g.plan_slug
    where g.user_id = p_user and (g.expires_at is null or g.expires_at > now())
    union all
    select 'free', 'free', null::uuid, -1) x
  -- highest plan wins; on a tie a paid source beats a grant ('subscription' > 'seat' > 'grant' > 'free')
  order by x.sort desc, x.source desc limit 1;
$function$;

CREATE OR REPLACE FUNCTION horsegpt.admin_plan_counts()
 RETURNS TABLE(plan_slug text, plan_name text, members integer, active integer, trialing integer, past_due integer, canceling integer, mrr_cents bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  return query
    with eff as (select po.plan_slug from horsegpt.accounts a cross join lateral horsegpt.billing_plan_of(a.user_id) po where a.status = 'active')
    select p.slug, p.name,
      (select count(*)::int from eff where eff.plan_slug = p.slug),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'active'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'trialing'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'past_due'),
      (select count(*)::int from horsegpt.subscriptions s where s.plan_slug = p.slug and s.cancel_at_period_end
         and horsegpt.sub_entitled(s.status, s.grace_until)),
      (select coalesce(sum(case when s.billing_interval = 'year' then coalesce(p.yearly_price_cents, 0) / 12
                                else coalesce(p.price_cents, 0) end * s.seats), 0)::bigint
         from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'active'
           and not horsegpt.on_plan_break(s.pause_from, s.pause_until))
    from horsegpt.plans p order by p.sort;
end $function$;

revoke all on function horsegpt.on_plan_break(timestamptz, timestamptz), horsegpt.setting_list(text), horsegpt.plan_break_choices(),
  horsegpt.my_plan_change(), horsegpt.billing_request_cancel(text, text), horsegpt.billing_request_break(integer),
  horsegpt.svc_subscription_state(jsonb, bigint), horsegpt.admin_cancel_reasons(integer) from public, anon, authenticated;
grant execute on function horsegpt.my_plan_change(), horsegpt.billing_request_cancel(text, text), horsegpt.billing_request_break(integer),
  horsegpt.admin_cancel_reasons(integer) to authenticated;
grant execute on function horsegpt.svc_subscription_state(jsonb, bigint) to service_role;

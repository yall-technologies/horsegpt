-- Undo of 20261224190000_horsegpt_plan_break_and_reasons: plan breaks and cancel reasons go away. Saved reasons, notes and break dates are lost with their columns.
-- Anyone on a break at Stripe keeps it there; their plan shows as paid here until Stripe bills again.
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
    union all
    select s.plan_slug, 'seat', s.id, p.sort
    from horsegpt.team_seats t join horsegpt.subscriptions s on s.id = t.subscription_id
    join horsegpt.plans p on p.slug = s.plan_slug
    where t.user_id = p_user and t.removed_at is null and t.accepted_at is not null
      and horsegpt.sub_entitled(s.status, s.grace_until)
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
         from horsegpt.subscriptions s where s.plan_slug = p.slug and s.status = 'active')
    from horsegpt.plans p order by p.sort;
end $function$;

drop function if exists horsegpt.admin_cancel_reasons(integer);
drop function if exists horsegpt.svc_subscription_state(jsonb, bigint);
drop function if exists horsegpt.billing_request_break(integer);
drop function if exists horsegpt.billing_request_cancel(text, text);
drop function if exists horsegpt.my_plan_change();
drop function if exists horsegpt.plan_break_choices();
drop function if exists horsegpt.setting_list(text);
drop function if exists horsegpt.on_plan_break(timestamptz, timestamptz);
delete from horsegpt.setting_definitions where key in ('cancel_reasons', 'plan_break_months');
delete from horsegpt.system_settings where key in ('cancel_reasons', 'plan_break_months');
alter table horsegpt.subscriptions drop column if exists pause_from, drop column if exists pause_until,
  drop column if exists cancel_reason, drop column if exists cancel_comment, drop column if exists stripe_state_at;

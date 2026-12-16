-- UNDO 20261217115000_horsegpt_learn_seller_name: puts back the 20261217110000 membership-paid function (fixed titles stay).
create or replace function horsegpt.svc_learn_membership_paid(p_membership uuid, p_invoice text, p_amount int, p_currency text,
  p_subscription text, p_period_end timestamptz, p_session text, p_livemode boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare m horsegpt.learn_memberships%rowtype; v_test boolean; v_new boolean;
begin
  select * into m from horsegpt.learn_memberships where id = p_membership for update;
  if m.id is null then return 'refused_unknown'; end if;
  if coalesce(p_livemode, false) and not coalesce((select (s.value #>> '{}')::boolean from horsegpt.system_settings s
                                                  where s.key = 'stripe_live_mode'), false) then return 'refused_live'; end if;
  if m.stripe_subscription_id is not null and p_subscription is not null and m.stripe_subscription_id <> p_subscription then
    return 'refused_subscription';
  end if;
  if lower(coalesce(p_currency, '')) <> 'usd' or p_amount < 1 or p_amount > m.monthly_cents then return 'refused_amount'; end if;
  if m.status = 'canceled' and m.started_at is not null then return 'refused_canceled'; end if;
  if m.status = 'pending' and exists (select 1 from horsegpt.learn_memberships o where o.member_id = m.member_id
             and o.creator_id = m.creator_id and o.status in ('active', 'past_due') and o.id <> m.id) then
    return 'refused_already_member';
  end if;
  v_test := not coalesce(p_livemode, false);
  update horsegpt.learn_memberships set status = 'active', started_at = coalesce(started_at, now()),
    stripe_session_id = coalesce(stripe_session_id, p_session), stripe_subscription_id = coalesce(stripe_subscription_id, p_subscription),
    current_period_end = greatest(coalesce(current_period_end, p_period_end), p_period_end), test_mode = v_test, canceled_at = null
  where id = m.id;
  v_new := horsegpt.learn_add_earning(m.creator_id, 'sale', 'membership', null, m.id, m.member_id,
    'Membership: ' || horsegpt.learn_author_name(m.creator_id), p_amount, 'sale:' || p_invoice, v_test);
  return case when v_new then 'paid' else 'duplicate' end;
end $$;
drop function if exists horsegpt.learn_seller_name(uuid);

-- 20261217115000 horsegpt_learn_seller_name
-- Fix found in the TEST proof (2026-12-16 07:02Z): membership sales were saved as "Membership: A HorseGPT member" because
-- learn_author_name -> display_name only answers for a signed-in member, and the Stripe return page / webhook run as the
-- server. learn_seller_name gives the same public name (same rules: under-18 creators stay "A HorseGPT member") without
-- needing a signed-in member; server-only. Fixes the rows already written.
-- Undo: web/supabase/undo/UNDO_20261217115000_horsegpt_learn_seller_name.sql
create or replace function horsegpt.learn_seller_name(p_creator uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when p_creator is null then 'HorseGPT'
              when horsegpt.is_minor_account(p_creator) then 'A HorseGPT member'
              else coalesce((select case a.name_display
                                      when 'full' then a.first_name || ' ' || a.last_name
                                      when 'first_only' then a.first_name
                                      else a.first_name || ' ' || left(a.last_name, 1) || '.' end
                             from horsegpt.accounts a where a.user_id = p_creator), 'A HorseGPT member') end;
$$;
revoke all on function horsegpt.learn_seller_name(uuid) from public, anon, authenticated;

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
    'Membership: ' || horsegpt.learn_seller_name(m.creator_id), p_amount, 'sale:' || p_invoice, v_test);
  return case when v_new then 'paid' else 'duplicate' end;
end $$;

update horsegpt.creator_earnings e set item_title = 'Membership: ' || horsegpt.learn_seller_name(e.creator_id)
where e.source_kind = 'membership' and e.item_title = 'Membership: A HorseGPT member'
  and horsegpt.learn_seller_name(e.creator_id) <> 'A HorseGPT member';

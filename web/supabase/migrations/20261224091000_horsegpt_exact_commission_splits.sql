-- Commission shares add up to the penny. Three faults found in the Dec 24 2026 check:
-- 1. Each level was rounded alone, so pennies went missing: 33 cents paid 31, 333 cents paid 332.
-- 2. A sale refunded in parts could leave an inviter a penny up or down.
-- 3. The marketplace count ran out of number room on a sale over about $2.68, so settling it would have failed,
--    and its table refused any split but 40/30/20/10 although the split is an Admin setting.
-- The pool share and the split stay Admin settings (learn_affiliate_pool_bps, learn_affiliate_tier_bps) and keep their values.
-- Changes no member data and no share already written.
-- Undo: web/supabase/undo/UNDO_20261224091000_horsegpt_exact_commission_splits.sql

-- One level's share: the running total through this level, less the running total before it. The levels always add up to the pool.
create or replace function horsegpt.affiliate_tier_cents(p_pool_cents integer, p_before_bps integer, p_bps integer)
returns integer language sql immutable set search_path = '' as $$
  select (round(p_pool_cents::numeric * least(p_before_bps + p_bps, 10000) / 10000)
        - round(p_pool_cents::numeric * least(p_before_bps, 10000) / 10000))::integer;
$$;
revoke all on function horsegpt.affiliate_tier_cents(integer, integer, integer) from public, anon, authenticated;

alter table horsegpt.affiliate_ledger drop constraint affiliate_ledger_split_bps_check;
alter table horsegpt.affiliate_ledger add constraint affiliate_ledger_split_bps_check check (split_bps between 0 and 10000);

CREATE OR REPLACE FUNCTION horsegpt.learn_affiliate_split()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_pool_bps int; v_tiers jsonb; v_pool int; v_cur uuid; v_seen uuid[]; v_tier int := 0; v_bps int; v_before int := 0; v_fee_back int; v_gross_back int; v_taken int; v_amt int;
  v_age text; v_sale horsegpt.creator_earnings%rowtype; r record; v_list jsonb := '[]'::jsonb;
  v_inviter uuid; v_invite uuid; v_kind text;
begin
  if new.entry_kind = 'sale' then
    v_pool_bps := least(greatest(coalesce((select (s.value #>> '{}')::int from horsegpt.system_settings s
                                           where s.key = 'learn_affiliate_pool_bps'), 2000), 0), 10000);
    v_tiers := coalesce((select s.value from horsegpt.system_settings s where s.key = 'learn_affiliate_tier_bps'),
                        '[4000, 3000, 2000, 1000]'::jsonb);
    v_pool := round(new.platform_fee_cents::numeric * v_pool_bps / 10000)::int;
    for r in select u.tier, u.user_id from horsegpt.paying_upline(new.buyer_id, 4) u order by u.tier loop
      v_tier := r.tier; v_cur := r.user_id;
      v_bps := least(greatest(coalesce((v_tiers ->> (v_tier - 1))::int, 0), 0), 10000);
      v_amt := horsegpt.affiliate_tier_cents(v_pool, v_before, v_bps);
      v_before := v_before + v_bps;
      v_age := horsegpt.learn_age_group(v_cur);
      insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, buyer_id, entry_kind, source_kind,
        platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, currency, affiliate_age_group, payout_route,
        available_on, test_mode, stripe_ref)
      values (new.id, v_tier, v_cur, new.buyer_id, 'sale', new.source_kind, new.platform_fee_cents, v_pool_bps, v_pool,
        v_bps, v_amt, new.currency, v_age, case when v_age = 'under_13' then 'parent' else 'member' end,
        new.available_on, new.test_mode, new.stripe_ref);
    end loop;
  else
    -- Take back from the same people, at the same shares, as the sale being refunded (latest sale of this purchase/membership).
    select ce.* into v_sale from horsegpt.creator_earnings ce
    where ce.entry_kind = 'sale' and coalesce(ce.purchase_id, ce.membership_id) = coalesce(new.purchase_id, new.membership_id)
      and ce.id <> new.id
    order by ce.created_at desc limit 1;
    if v_sale.id is not null then
      -- Everything refunded since that sale, this refund included (refunds are negative).
      select sum(b.platform_fee_cents), sum(b.gross_cents) into v_fee_back, v_gross_back from horsegpt.creator_earnings b
      where b.entry_kind <> 'sale' and b.created_at >= v_sale.created_at
        and coalesce(b.purchase_id, b.membership_id) = coalesce(new.purchase_id, new.membership_id);
      for r in select * from horsegpt.learn_affiliate_earnings x where x.earning_id = v_sale.id order by x.tier loop
        v_pool := round(new.platform_fee_cents::numeric * r.pool_bps / 10000)::int;
        select coalesce(sum(t.amount_cents), 0) into v_taken
        from horsegpt.learn_affiliate_earnings t join horsegpt.creator_earnings b on b.id = t.earning_id
        where t.tier = r.tier and b.entry_kind <> 'sale' and b.created_at >= v_sale.created_at
          and coalesce(b.purchase_id, b.membership_id) = coalesce(new.purchase_id, new.membership_id);
        -- A full refund takes back exactly what was paid. A part refund takes its part, never more than was paid.
        v_amt := case when v_sale.gross_cents + v_gross_back <= 0 then -r.amount_cents
                 else greatest(-r.amount_cents,
                   horsegpt.affiliate_tier_cents(round(v_fee_back::numeric * r.pool_bps / 10000)::int, v_before, r.tier_bps)) end;
        v_amt := least(v_amt - v_taken, 0);
        v_before := v_before + r.tier_bps;
        insert into horsegpt.learn_affiliate_earnings (earning_id, tier, affiliate_id, buyer_id, entry_kind, source_kind,
          platform_fee_cents, pool_bps, pool_cents, tier_bps, amount_cents, currency, affiliate_age_group, payout_route,
          available_on, test_mode, stripe_ref)
        values (new.id, r.tier, r.affiliate_id, new.buyer_id, new.entry_kind, new.source_kind, new.platform_fee_cents,
          r.pool_bps, v_pool, r.tier_bps, v_amt, new.currency, r.affiliate_age_group, r.payout_route,
          new.available_on, new.test_mode, new.stripe_ref);
      end loop;
    end if;
  end if;

  -- Event for Yalls Affiliates / Yalls Cash, same kinds as plan sales.
  select coalesce(jsonb_agg(jsonb_build_object('tier', x.tier, 'yalls_id', x.affiliate_id, 'amount_cents', x.amount_cents,
                                               'payout_route', x.payout_route) order by x.tier), '[]'::jsonb),
         max(x.pool_cents)
    into v_list, v_pool
  from horsegpt.learn_affiliate_earnings x where x.earning_id = new.id;
  select a.invited_by, a.invite_id into v_inviter, v_invite from horsegpt.accounts a where a.user_id = new.buyer_id;
  v_kind := case new.entry_kind when 'sale' then 'sale_paid' else new.entry_kind end;
  perform horsegpt.emit_event(v_kind, v_kind || ':learn:' || new.stripe_ref,
    horsegpt.affiliate_payload(v_invite, v_inviter, new.buyer_id, jsonb_build_object(
      'source', 'learn', 'item_kind', new.source_kind, 'earning_id', new.id,
      'gross_cents', new.gross_cents, 'fee_cents', new.platform_fee_cents, 'net_cents', new.net_cents,
      'affiliate_pool_cents', coalesce(v_pool, 0), 'affiliate_tiers', v_list,
      'currency', new.currency, 'stripe_id', new.stripe_ref, 'test_mode', new.test_mode)), new.created_at);
  return null;
end $function$;

CREATE OR REPLACE FUNCTION horsegpt.lane4_accrue_tiers(p_tx uuid, p_spender uuid, p_cents integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_cursor uuid := p_spender;
declare v_tier integer := 1;
declare v_inviter uuid;
declare v_pool integer;
declare v_bps integer;
declare v_share integer;
declare v_rows integer := 0;
declare v_before integer := 0;
declare v_pool_cents integer;
begin
  v_pool := horsegpt.setting_int('learn_affiliate_pool_bps', 10000);
  v_pool_cents := round(p_cents::numeric * v_pool / 10000)::integer;
  while v_tier <= 4 loop
    select d.inviter_identity_id into v_inviter
      from horsegpt.affiliate_downline d where d.member_identity_id = v_cursor;
    exit when v_inviter is null;
    v_bps := horsegpt.lane4_tier_bps(v_tier);
    v_share := horsegpt.affiliate_tier_cents(v_pool_cents, v_before, v_bps);
    v_before := v_before + v_bps;
    insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, amount_cents, hold_until, status)
    values (p_tx, v_inviter, v_tier, v_bps, v_share, horsegpt.lane4_hold_until(), 'held');
    insert into horsegpt.affiliate_gate2 (owner_id, hold_until, stage)
    values (v_inviter, horsegpt.lane4_hold_until(), 'held')
    on conflict (owner_id) do update set stage = case
      when horsegpt.affiliate_gate2.stage = 'released' then 'released' else 'held' end;
    v_cursor := v_inviter;
    v_tier := v_tier + 1;
    v_rows := v_rows + 1;
  end loop;
  return v_rows;
end $function$;

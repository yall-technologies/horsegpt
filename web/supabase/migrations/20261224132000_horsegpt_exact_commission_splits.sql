-- Commission shares add up to the penny. Three faults found in the Dec 24 2026 check:
-- 1. Each level was rounded alone, so pennies went missing: 33 cents paid 31, 333 cents paid 332.
-- 2. A sale refunded in parts could leave an inviter a penny up or down.
-- 3. The marketplace count ran out of number room on a sale over about $2.68, so settling it would have failed,
--    and its table refused any split but 40/30/20/10 although the split is an Admin setting. The split a sale used is now
--    kept in share_bps (20261224131000); split_bps only says which level the line is.
-- The pool share and the split stay Admin settings (learn_affiliate_pool_bps, learn_affiliate_tier_bps) and keep their values.
-- Changes no member data and no share already written.
-- Undo: web/supabase/undo/UNDO_20261224132000_horsegpt_exact_commission_splits.sql

-- One level's share: the running total through this level, less the running total before it. The levels always add up to the pool.
create or replace function horsegpt.affiliate_tier_cents(p_pool_cents integer, p_before_bps integer, p_bps integer)
returns integer language sql immutable set search_path = '' as $$
  select (round(p_pool_cents::numeric * least(p_before_bps + p_bps, 10000) / 10000)
        - round(p_pool_cents::numeric * least(p_before_bps, 10000) / 10000))::integer;
$$;
revoke all on function horsegpt.affiliate_tier_cents(integer, integer, integer) from public, anon, authenticated;

-- Works out what one Learn share line is worth as it is written, so no writer of these lines can round on its own.
create or replace function horsegpt.learn_share_exact()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_line horsegpt.creator_earnings%rowtype; v_sale horsegpt.creator_earnings%rowtype;
  v_paid horsegpt.learn_affiliate_earnings%rowtype;
  v_before int; v_fee_back int; v_gross_back int; v_taken int;
begin
  if new.entry_kind = 'sale' then
    select coalesce(sum(x.tier_bps), 0) into v_before
      from horsegpt.learn_affiliate_earnings x where x.earning_id = new.earning_id and x.tier < new.tier;
    new.amount_cents := horsegpt.affiliate_tier_cents(new.pool_cents, v_before, new.tier_bps);
    return new;
  end if;
  -- A refund: the latest sale of the same purchase or membership, and what this person was paid on it.
  select e.* into v_line from horsegpt.creator_earnings e where e.id = new.earning_id;
  select e.* into v_sale from horsegpt.creator_earnings e
   where e.entry_kind = 'sale' and e.id <> v_line.id
     and coalesce(e.purchase_id, e.membership_id) = coalesce(v_line.purchase_id, v_line.membership_id)
   order by e.created_at desc limit 1;
  select x.* into v_paid from horsegpt.learn_affiliate_earnings x where x.earning_id = v_sale.id and x.tier = new.tier;
  if v_paid.id is null then return new; end if;
  select coalesce(sum(x.tier_bps), 0) into v_before
    from horsegpt.learn_affiliate_earnings x where x.earning_id = v_sale.id and x.tier < new.tier;
  -- Everything refunded since that sale, this refund included (refunds are negative).
  select sum(b.platform_fee_cents), sum(b.gross_cents) into v_fee_back, v_gross_back from horsegpt.creator_earnings b
   where b.entry_kind <> 'sale' and b.created_at >= v_sale.created_at
     and coalesce(b.purchase_id, b.membership_id) = coalesce(v_line.purchase_id, v_line.membership_id);
  select coalesce(sum(t.amount_cents), 0) into v_taken
    from horsegpt.learn_affiliate_earnings t join horsegpt.creator_earnings b on b.id = t.earning_id
   where t.tier = new.tier and b.entry_kind <> 'sale' and b.created_at >= v_sale.created_at
     and coalesce(b.purchase_id, b.membership_id) = coalesce(v_line.purchase_id, v_line.membership_id);
  -- A full refund takes back exactly what was paid. A part refund takes its part, never more than was paid.
  new.amount_cents := least(0, -v_taken + case
    when v_sale.gross_cents + v_gross_back <= 0 then -v_paid.amount_cents
    else greatest(-v_paid.amount_cents,
      horsegpt.affiliate_tier_cents(round(v_fee_back::numeric * v_paid.pool_bps / 10000)::int, v_before, v_paid.tier_bps)) end);
  return new;
end $$;
revoke all on function horsegpt.learn_share_exact() from public, anon, authenticated;
create trigger learn_affiliate_earnings_exact before insert on horsegpt.learn_affiliate_earnings
  for each row execute function horsegpt.learn_share_exact();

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
    insert into horsegpt.affiliate_ledger (tx_id, recipient_id, tier, split_bps, share_bps, amount_cents, hold_until, status)
    values (p_tx, v_inviter, v_tier, (array[4000, 3000, 2000, 1000])[v_tier], v_bps, v_share, horsegpt.lane4_hold_until(), 'held');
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

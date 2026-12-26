-- Undoes 20261224136000: the pool goes back to 20 percent if it is still one third, and a sale pays from its whole price again.
-- Ledger lines and shares already written stay.
CREATE OR REPLACE FUNCTION horsegpt.lane4_settle_marketplace_sale(p_order uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o horsegpt.tradingpost_orders%rowtype;
declare v_paper uuid;
declare v_entry uuid;
declare v_uid uuid := (select auth.uid());
declare v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order for update;
  if o.id is null then
    raise exception 'HG_NOT_FOUND: order' using errcode = '22023';
  end if;
  if v_uid is not null and v_uid is distinct from o.seller_id and not horsegpt.is_admin() then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if v_uid is null and v_role is distinct from 'service_role' and current_user not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'HG_FORBIDDEN: settle' using errcode = '42501';
  end if;
  if o.status = 'settled' then
    select id into v_entry from horsegpt.barnledger_entries where source_order_id = p_order;
    select id into v_paper from horsegpt.dealpapers where order_id = p_order;
    return jsonb_build_object(
      'order_id', p_order, 'barnledger_entry', v_entry, 'dealpaper_id', v_paper,
      'seller_payout_held', true, 'idempotent', true
    );
  end if;
  if o.status is distinct from 'paid' then
    raise exception 'HG_NOT_PAID: only a paid order can be settled' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set status = 'settled' where id = p_order and status = 'paid';
  insert into horsegpt.pay_accounts (owner_id, kind, onboarding_gate, payouts_held)
  values (o.seller_id, 'seller', 1, true)
  on conflict (owner_id, kind) do nothing;
  perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'payable:seller', o.amount_cents);
  insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, source_order_id, memo)
  values (o.seller_id, o.horse_uuid, 'sale', o.amount_cents, current_date, p_order, 'TradingPost settled sale')
  on conflict do nothing
  returning id into v_entry;
  perform horsegpt.lane4_accrue_tiers(p_order, o.buyer_id, o.amount_cents);
  perform horsegpt.lane4_accrue_tiers(p_order, o.seller_id, o.amount_cents);
  perform horsegpt.lane4_enqueue_outbox(
    'marketplace_order_settled',
    'settle-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'buyer_id', o.buyer_id, 'seller_id', o.seller_id, 'gross_cents', o.amount_cents)
  );
  perform horsegpt.lane4_enqueue_outbox(
    'sale_paid',
    'sale-' || p_order::text,
    jsonb_build_object('order_id', p_order, 'gross_cents', o.amount_cents, 'item_kind', 'marketplace')
  );
  insert into horsegpt.dealpapers (owner_id, counterparty_id, horse_uuid, kind, status, signed_at, order_id)
  values (o.seller_id, o.buyer_id, o.horse_uuid, 'bill_of_sale', 'signed', now(), p_order)
  on conflict do nothing
  returning id into v_paper;
  if o.horse_uuid is not null then
    update core.graph_edges
       set valid_to = now(), is_active = false
     where from_uuid = o.horse_uuid
       and relation_type = 'owned_by'
       and is_active
       and valid_to is null;
    insert into core.graph_edges (
      from_uuid, from_type, relation_type, to_uuid, to_type, valid_from, provenance_kind, visibility_scope, metadata
    ) values (
      o.horse_uuid, 'animal', 'owned_by', o.buyer_id, 'person', now(), 'verified', 'members',
      jsonb_build_object('share_bps', 10000, 'source', 'tradingpost_settle')
    )
    on conflict do nothing;
  end if;
  return jsonb_build_object(
    'order_id', p_order,
    'barnledger_entry', v_entry,
    'dealpaper_id', v_paper,
    'seller_payout_held', true,
    'idempotent', false
  );
end $function$;

delete from horsegpt.setting_definitions where key = 'marketplace_fee_bps';
delete from horsegpt.system_settings where key = 'marketplace_fee_bps';
update horsegpt.system_settings
   set value = '2000'::jsonb, description = 'Share of the Learn platform fee paid to affiliates, in basis points of the fee (2000 = 20%). Kinnon 2026-12-16 06:38Z.', updated_at = now()
 where key = 'learn_affiliate_pool_bps' and value = '3333'::jsonb;

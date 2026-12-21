-- Lane 4: settled marketplace sale cascade across BarnLedger, affiliates, DealPapers, StableBook. Additive.
-- Undo: supabase/undo/UNDO_20261221030600_horsegpt_lane4_cascade.sql

create or replace function horsegpt.lane4_settle_marketplace_sale(p_order uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare o horsegpt.tradingpost_orders%rowtype;
declare v_paper uuid;
declare v_entry uuid;
begin
  select * into o from horsegpt.tradingpost_orders where id = p_order;
  if o.id is null then
    raise exception 'HG_NOT_FOUND: order' using errcode = '22023';
  end if;
  update horsegpt.tradingpost_orders set status = 'settled' where id = p_order;
  insert into horsegpt.pay_accounts (owner_id, kind, onboarding_gate, payouts_held)
  values (o.seller_id, 'seller', 1, true)
  on conflict (owner_id, kind) do nothing;
  perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'payable:seller', o.amount_cents);
  insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, source_order_id, memo)
  values (o.seller_id, o.horse_uuid, 'sale', o.amount_cents, current_date, p_order, 'TradingPost settled sale')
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
    );
  end if;
  return jsonb_build_object(
    'order_id', p_order,
    'barnledger_entry', v_entry,
    'dealpaper_id', v_paper,
    'seller_payout_held', true
  );
end $$;

revoke all on function horsegpt.lane4_settle_marketplace_sale(uuid) from public, anon;
grant execute on function horsegpt.lane4_settle_marketplace_sale(uuid) to authenticated;

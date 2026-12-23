-- Three holes found in the Dec 23 2026 audit. Changes no data.
-- 1. A seller could settle an order nobody had paid for. Now only a paid order settles; settling twice is still harmless.
-- 2. The graph walk ran signed out and skipped who-can-see-it. Now it follows only links the caller may see.
-- 3. Anyone signed out could post questions to any ranch site, even an unpublished one. Now members only, published sites only.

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

CREATE OR REPLACE FUNCTION horsegpt.graph_traverse(p_start uuid, p_relation text, p_cursor uuid, p_limit integer)
 RETURNS TABLE(edge_uuid uuid, from_uuid uuid, to_uuid uuid, relation_type text, hop integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_hops integer;
  v_page integer;
begin
  v_hops := horsegpt.setting_int('graph_max_hops', 6);
  v_page := coalesce(p_limit, horsegpt.setting_int('graph_page_size', 20));
  return query
  with recursive walk as (
    select e.edge_uuid, e.from_uuid, e.to_uuid, e.relation_type, 1 as hop,
           array[e.from_uuid, e.to_uuid] as path
      from core.graph_edges e
     where e.from_uuid = p_start and e.is_active
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
       and (p_relation is null or e.relation_type = p_relation)
    union all
    select e.edge_uuid, e.from_uuid, e.to_uuid, e.relation_type, w.hop + 1,
           w.path || e.to_uuid
      from walk w
      join core.graph_edges e on e.from_uuid = w.to_uuid and e.is_active
     where w.hop < v_hops
       and core.edge_visible(e.from_uuid, e.to_uuid, e.visibility_scope, e.from_type, e.to_type)
       and (p_relation is null or e.relation_type = p_relation)
       and not (e.to_uuid = any (w.path))
  )
  select w.edge_uuid, w.from_uuid, w.to_uuid, w.relation_type, w.hop
    from walk w
   where p_cursor is null or w.edge_uuid > p_cursor
   order by w.edge_uuid
   limit v_page;
end $function$;
revoke all on function horsegpt.graph_traverse(uuid, text, uuid, integer) from public, anon;

CREATE OR REPLACE FUNCTION horsegpt.yallsify_ask(p_site uuid, p_question text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
  if not horsegpt.is_member() then
    raise exception 'HG_SIGNED_OUT: sign in to ask' using errcode = '42501';
  end if;
  if not exists (select 1 from horsegpt.yallsify_sites s
                  where s.id = p_site and (s.published or s.owner_id = (select auth.uid()))
                    and not horsegpt.blocked_either(s.owner_id)) then
    raise exception 'HG_NOT_FOUND: site' using errcode = '22023';
  end if;
  insert into horsegpt.yallsify_questions (site_id, asker_id, question)
  values (p_site, (select auth.uid()), btrim(p_question))
  returning id into v_id;
  return v_id;
end $function$;
revoke all on function horsegpt.yallsify_ask(uuid, text) from public, anon;

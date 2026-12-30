-- Undo of 20261226210200_horsegpt_market_deals.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists tradingpost_quiet_words on horsegpt.tradingpost_orders;
drop trigger if exists tradingpost_refund_guard on horsegpt.tradingpost_orders;
drop policy if exists dealpapers_parent on horsegpt.dealpapers;
drop policy if exists dealpapers_quiet on horsegpt.dealpapers;
delete from core.node_sources where home_table in ('market_case_notes', 'market_offers', 'market_payments', 'market_saver_prices', 'market_visits');
CREATE OR REPLACE FUNCTION horsegpt.guard_listing_inquiry()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if (select auth.uid()) is not null and not horsegpt.listing_is_mine(old.listing_id)
     and new.status is distinct from old.status and new.status <> 'closed' then
    raise exception 'HG_INQUIRY_LOCKED: only the seller can answer, accept or decline' using errcode = '42501';
  end if;
  return new;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.can_review_listing(p_listing uuid, p_seller uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select horsegpt.is_member() and p_seller <> (select auth.uid()) and exists (
    select 1 from horsegpt.listing_inquiries i join horsegpt.listings l on l.id = i.listing_id
    where i.listing_id = p_listing and i.buyer_id = (select auth.uid()) and l.seller_id = p_seller);
$function$;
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
declare v_fee integer;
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
  v_fee := round(o.amount_cents::numeric * coalesce(horsegpt.setting_int('marketplace_fee_bps'), 0) / 10000)::integer;
  perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'payable:seller', o.amount_cents - v_fee);
  if v_fee > 0 then
    perform horsegpt.lane4_post_ledger(p_order, 'cash:buyer', 'income:marketplace_fee', v_fee);
  end if;
  insert into horsegpt.barnledger_entries (owner_id, horse_uuid, category_key, amount_cents, occurred_on, source_order_id, memo)
  values (o.seller_id, o.horse_uuid, 'sale', o.amount_cents, current_date, p_order, 'TradingPost settled sale')
  on conflict do nothing
  returning id into v_entry;
  -- One pool a sale, from the fee, to the four people above the buyer, the same as Learn sales.
  if v_fee > 0 then
    perform horsegpt.lane4_accrue_tiers(p_order, o.buyer_id, v_fee);
  end if;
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
CREATE OR REPLACE FUNCTION horsegpt.listing_contact(p_listing uuid, p_kind text, p_body text, p_offer_cents bigint DEFAULT NULL::bigint)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid()); v_l horsegpt.listings%rowtype; v_thread uuid; v_id uuid; v_text text;
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into v_l from horsegpt.listings l where l.id = p_listing;
  if not found or not horsegpt.can_view_listing(p_listing) or v_l.status <> 'active' or v_l.expires_at <= now() then
    raise exception 'HG_NOT_FOUND: this ad is not open' using errcode = '22023';
  end if;
  if v_l.seller_id = v_me or horsegpt.listing_is_mine(p_listing) then
    raise exception 'HG_OWN_LISTING: this is your own ad' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_l.seller_id) then
    raise exception 'HG_DM_NOT_ALLOWED: unavailable' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('question', 'trial', 'offer', 'visit') then
    raise exception 'HG_BAD_KIND: pick question, trial, offer or visit' using errcode = '22023';
  end if;
  if char_length(v_body) not between 1 and 2000 then
    raise exception 'HG_BAD_BODY: write a message (up to 2000 characters)' using errcode = '22023';
  end if;
  if p_kind = 'offer' and (p_offer_cents is null or p_offer_cents < 1 or p_offer_cents > 10000000000) then
    raise exception 'HG_BAD_OFFER: enter your offer' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.listing_inquiries i where i.buyer_id = v_me and i.created_at > now() - interval '1 day') >= horsegpt.setting_int('seller_messages_per_day', 20) then
    raise exception 'HG_RATE_LIMIT: % messages to sellers a day; try again tomorrow', horsegpt.setting_int('seller_messages_per_day', 20) using errcode = '54000';
  end if;
  v_thread := horsegpt.dm_open(v_l.seller_id);   -- raises HG_DM_NOT_ALLOWED (blocked, youth rule, unavailable)
  v_text := case p_kind when 'question' then 'Question' when 'trial' then 'Trial request' when 'offer' then 'Offer'
                        else 'Visit request' end
            || ' about your ad "' || v_l.title || '"'
            || case when p_kind = 'offer' then ': $' || to_char(p_offer_cents / 100.0, 'FM999,999,999,990.00') else '' end
            || chr(10) || chr(10) || v_body;
  perform horsegpt.dm_send(v_thread, left(v_text, 4000), '[]'::jsonb,
    case when v_l.animal_id is not null then jsonb_build_object('kind', 'animal', 'id', v_l.animal_id) end);
  insert into horsegpt.listing_inquiries (listing_id, buyer_id, kind, body, offer_cents, dm_thread_id)
  values (p_listing, v_me, p_kind, v_body, case when p_kind = 'offer' then p_offer_cents end, v_thread)
  returning id into v_id;
  insert into horsegpt.sales_leads (created_by, barn_id, animal_id, buyer_name, buyer_user_id, source, status, listing_ref, notes)
  values (v_l.seller_id, null, v_l.animal_id, left(horsegpt.member_label(v_me, null), 120), v_me, 'HorseGPT market',
          case p_kind when 'offer' then 'offer' when 'visit' then 'visit' when 'trial' then 'visit' else 'new' end,
          p_listing, left(v_body, 2000));
  return v_id;
end $function$;
drop table if exists horsegpt.market_case_notes, horsegpt.market_offers, horsegpt.market_payments, horsegpt.market_saver_prices, horsegpt.market_visits cascade;
drop function if exists
  horsegpt.case_note_quiet(uuid,uuid),
  horsegpt.deal_paper_sign(uuid,text,text),
  horsegpt.deal_paper_terms(uuid,text,text),
  horsegpt.guard_quiet_words(),
  horsegpt.guard_refund_due(),
  horsegpt.guardian_teen_market(uuid),
  horsegpt.in_market_deal(uuid),
  horsegpt.listing_first_reply(uuid),
  horsegpt.market_buy(uuid,uuid,bigint),
  horsegpt.market_case_close(uuid,text),
  horsegpt.market_case_list(uuid),
  horsegpt.market_case_move(uuid,boolean),
  horsegpt.market_case_say(uuid,text,boolean),
  horsegpt.market_deal_cancel(uuid,text),
  horsegpt.market_deal_open(uuid,uuid,bigint,text,uuid,uuid,integer,text),
  horsegpt.market_deal_reopen(uuid,text),
  horsegpt.market_deal_sold(uuid),
  horsegpt.market_deal_step(uuid,text),
  horsegpt.market_deals_list(uuid,boolean),
  horsegpt.market_fee_bps(uuid),
  horsegpt.market_hand_over(uuid),
  horsegpt.market_may_buy(uuid),
  horsegpt.market_ask_parent(uuid),
  horsegpt.market_offer_answer(uuid,text,bigint,text),
  horsegpt.market_offer_make(uuid,bigint,text,bigint),
  horsegpt.market_offer_parent(uuid,boolean),
  horsegpt.market_offer_tell(uuid),
  horsegpt.market_offers_list(uuid),
  horsegpt.market_paper_fill(uuid),
  horsegpt.market_parent_first(uuid,uuid),
  horsegpt.market_paper_name(uuid),
  horsegpt.market_paper_words(text,jsonb),
  horsegpt.market_refund_done(uuid),
  horsegpt.market_special_send(uuid,bigint),
  horsegpt.market_visit_answer(uuid,text,text),
  horsegpt.market_visit_ask(uuid,jsonb),
  horsegpt.market_visits_list(boolean),
  horsegpt.my_ad_numbers(),
  horsegpt.record_market_payment(text,uuid,uuid,integer,text,text),
  horsegpt.refund_market_payment(text),
  horsegpt.tradingpost_refund(uuid,text) cascade;
drop index if exists horsegpt.dealpapers_other_idx;
drop index if exists horsegpt.dealpapers_visit_uidx;
drop index if exists horsegpt.tradingpost_orders_buyer_idx;
drop index if exists horsegpt.tradingpost_orders_listing_idx;
drop index if exists horsegpt.tradingpost_orders_seller_idx;
drop index if exists horsegpt.tradingpost_orders_wait_idx;
alter table horsegpt.dealpapers drop column if exists body, drop column if exists liens, drop column if exists other_signed, drop column if exists other_signed_at, drop column if exists owner_signed, drop column if exists owner_signed_at, drop column if exists terms, drop column if exists title, drop column if exists visit_id;
alter table horsegpt.tradingpost_orders drop column if exists cancel_asked_at, drop column if exists cancel_asked_by, drop column if exists cancel_reason, drop column if exists cancelled_by, drop column if exists deposit_at, drop column if exists deposit_cents, drop column if exists got_item_at, drop column if exists got_money_at, drop column if exists handed_at, drop column if exists kind, drop column if exists lot_id, drop column if exists offer_id, drop column if exists refund_due_at, drop column if exists refund_reason, drop column if exists sent_money_at, drop column if exists staff_asked_at, drop column if exists terms;

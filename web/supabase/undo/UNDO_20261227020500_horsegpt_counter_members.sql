-- Undo of 20261227020500_horsegpt_counter_members.sql. Put the older web version back first. What members saved in the new tables goes with them.
CREATE OR REPLACE FUNCTION horsegpt.market_minute_run()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; v_n integer := 0;
begin
  for r in update horsegpt.market_offers o set status = 'expired', answered_at = now() where o.id in (select x.id from horsegpt.market_offers x where x.status in ('open', 'waiting_parent') and x.expires_at <= now() limit 200) returning o.id, o.buyer_id, o.seller_id, o.from_buyer, o.listing_id loop
    perform horsegpt.notify(case when r.from_buyer then r.buyer_id else r.seller_id end, 'messages', 'offer_expired', 'Your offer ran out with no answer', l.title, '/market/offers', null, 'market_offer', r.id) from horsegpt.listings l where l.id = r.listing_id;
    v_n := v_n + 1;
  end loop;
  -- a buyer who has the item and reported nothing: the sale is released after the set days
  if horsegpt.setting_int('deal_release_days', 3) > 0 then
    for r in update horsegpt.tradingpost_orders o set released_at = now() where o.id in (select x.id from horsegpt.tradingpost_orders x where x.status = 'paid' and x.released_at is null and x.problem_at is null and x.refund_due_at is null and x.got_item_at < now() - make_interval(days => horsegpt.setting_int('deal_release_days', 3)) limit 200) returning o.id, o.buyer_id, o.seller_id loop
      perform horsegpt.audit_write('market.order_auto_release', 'tradingpost_order', r.id::text, null, null, 'no problem reported');
      perform horsegpt.notify(w.who, 'messages', 'deal_released', 'The sale was released to the seller', null, '/market/deals/' || r.id, null, 'tradingpost_order', r.id) from unnest(array[r.buyer_id, r.seller_id]) w(who);
      v_n := v_n + 1;
    end loop;
  end if;
  return v_n + horsegpt.shop_reminders_run() + horsegpt.market_alerts_run();
end $function$;
drop function if exists
  horsegpt.store_buyer_ok(uuid,uuid),
  horsegpt.store_link_save(uuid,uuid,integer),
  horsegpt.store_members_list(uuid),
  horsegpt.store_my_owed(uuid),
  horsegpt.store_my_specials(uuid),
  horsegpt.store_pick(uuid,boolean),
  horsegpt.store_repeat_drop(uuid),
  horsegpt.store_repeat_price(uuid),
  horsegpt.store_repeat_save(uuid,jsonb),
  horsegpt.store_repeat_send(uuid,integer),
  horsegpt.store_repeat_sent(uuid,uuid),
  horsegpt.store_run() cascade;

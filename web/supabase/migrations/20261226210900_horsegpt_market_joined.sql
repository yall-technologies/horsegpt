-- The Marketplace together with the apps before it.
-- 1) One way to report an ad: report_ad and the staff reports page, from the safety fixes (20261226110000 and 130000). What the Marketplace adds is the wait:
--    once enough members have an open report on an ad, nobody else sees it until staff decide. Staff leave it up and it goes on as it was, or they hide it
--    and its seller can ask for a second look, like everyone else. A buyer in an open deal is told when the ad comes down.
-- 2) "Download my data" holds what the Marketplace keeps about a member (market_my_data). Left out: market_notices, which only says that a notice was sent,
--    and market_case_notes, what each side and staff wrote about a problem.
-- The functions it shares with other apps are in 20261226214000. Additive; changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226210900_horsegpt_market_joined.sql

create or replace function horsegpt.ad_report_opened() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_title text; r record;
begin
  if (select count(distinct x.reporter) from horsegpt.reports x where x.exact_kind = 'listing' and x.target_id = new.target_id and x.status = 'open') < horsegpt.setting_int('ad_reports_to_hide', 3) then return null; end if;
  update horsegpt.listings set held_at = now() where id = new.target_id and held_at is null and hidden_at is null returning title into v_title;
  if not found then return null; end if;
  for r in select a.user_id from horsegpt.admins a loop
    perform horsegpt.notify(r.user_id, 'safety', 'ad_held', 'A reported ad is hidden until you decide', v_title, '/admin/reports', null, 'listing', new.target_id);
  end loop;
  return null;
end $$;
-- The automatic check has no reporter, so it never hides an ad by itself.
create trigger ad_report_opened after insert on horsegpt.reports for each row when (new.exact_kind = 'listing' and new.reporter is not null and new.status = 'open') execute function horsegpt.ad_report_opened();

create or replace function horsegpt.ad_report_closed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.listings l set held_at = null where l.id = new.target_id and l.held_at is not null
     and not exists (select 1 from horsegpt.reports x where x.exact_kind = 'listing' and x.target_id = l.id and x.status = 'open' and x.reporter is not null);
  return null;
end $$;
create trigger ad_report_closed after update of status on horsegpt.reports for each row when (new.exact_kind = 'listing' and old.status = 'open' and new.status <> 'open') execute function horsegpt.ad_report_closed();

create or replace function horsegpt.ad_taken_down() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select o.id, o.buyer_id from horsegpt.tradingpost_orders o where o.listing_uuid = new.id and o.status = 'open' and o.cancelled_at is null and o.done_at is null loop
    perform horsegpt.notify(r.buyer_id, 'safety', 'deal_ad_down', 'HorseGPT took down the ad for your deal', 'Look at the deal again before you pay or pick anything up.', '/market/deals/' || r.id, null, 'tradingpost_order', r.id);
  end loop;
  return null;
end $$;
create trigger ad_taken_down after update of hidden_at on horsegpt.listings for each row when (old.hidden_at is null and new.hidden_at is not null) execute function horsegpt.ad_taken_down();
revoke all on function horsegpt.ad_report_opened(), horsegpt.ad_report_closed(), horsegpt.ad_taken_down() from public, anon, authenticated;

-- What the Marketplace keeps about the signed-in member. The other person shows by name, never by id. What the other side wrote stays out, and so does
-- that an offer was under the seller's private lowest price.
create or replace function horsegpt.market_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); ids constant text[] := array['user_id', 'owner_id', 'buyer_id', 'seller_id', 'asked_by', 'payer_id', 'counterparty_id', 'sold_by', 'hidden_by', 'released_by', 'problem_by', 'cancelled_by', 'cancel_asked_by'];
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'ads', coalesce((select jsonb_agg(to_jsonb(x) - ids
        || jsonb_build_object('private', (select to_jsonb(p) - array['id', 'listing_id'] from horsegpt.listing_private p where p.listing_id = x.id),
             'price_changes', (select jsonb_agg(to_jsonb(c) - array['id', 'listing_id'] order by c.created_at) from horsegpt.listing_price_changes c where c.listing_id = x.id),
             'group_boards', (select jsonb_agg(to_jsonb(g) - array['id', 'listing_id']) from horsegpt.listing_groups g where g.listing_id = x.id),
             'special_prices', (select jsonb_agg(to_jsonb(s) - array['id', 'listing_id']) from horsegpt.market_saver_prices s where s.listing_id = x.id)))
      from horsegpt.listings x where x.seller_id = v_me), '[]'),
    'ads_saved', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.listing_saves x where x.user_id = v_me), '[]'),
    'ad_searches_saved', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.listing_alerts x where x.owner_id = v_me), '[]'),
    'wanted_ads', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.market_wants x where x.user_id = v_me), '[]'),
    'ad_questions_asked', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'answer') from horsegpt.listing_questions x where x.asked_by = v_me), '[]'),
    'ads_reported', coalesce((select jsonb_agg(jsonb_build_object('ad', x.target_id, 'reason', x.reason, 'note', x.note, 'status', x.status, 'at', x.created_at)) from horsegpt.reports x where x.reporter = v_me and x.exact_kind = 'listing'), '[]'))
  || jsonb_build_object(
    'offers', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'too_low' - case when x.from_buyer = (x.buyer_id = v_me) then '' else 'note' end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.market_offers x where v_me in (x.buyer_id, x.seller_id) and (x.buyer_id = v_me or x.sent_at is not null)), '[]'),
    'visits_and_trials', coalesce((select jsonb_agg(to_jsonb(x) - ids - case when x.buyer_id = v_me then array['answer'] else array['who', 'note'] end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.market_visits x where v_me in (x.buyer_id, x.seller_id)), '[]'),
    'deals', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'idempotency_key'
        - case when x.problem_by = v_me then '' else 'problem_reason' end - case when v_me in (x.cancelled_by, x.cancel_asked_by) then '' else 'cancel_reason' end
        || jsonb_build_object('buyer', horsegpt.display_name(x.buyer_id), 'seller', horsegpt.display_name(x.seller_id)))
      from horsegpt.tradingpost_orders x where v_me in (x.buyer_id, x.seller_id)), '[]'),
    'deal_card_payments', coalesce((select jsonb_agg(to_jsonb(x) - ids - 'stripe_session_id' - 'payment_intent') from horsegpt.market_payments x where x.payer_id = v_me), '[]'),
    'sale_papers', coalesce((select jsonb_agg(to_jsonb(x) - ids - case when x.status <> 'signed' and horsegpt.market_quiet_me(x.owner_id, x.counterparty_id) then array['body', 'terms', 'liens'] else '{}'::text[] end
        || jsonb_build_object('from', horsegpt.display_name(x.owner_id), 'to', horsegpt.display_name(x.counterparty_id)))
      from horsegpt.dealpapers x where v_me in (x.owner_id, x.counterparty_id)), '[]'))
  || jsonb_build_object(
    'shops', coalesce((select jsonb_agg(to_jsonb(x) - ids
        || jsonb_build_object('products', (select jsonb_agg(to_jsonb(p) - array['shop_id', 'search'] || jsonb_build_object('sizes', (select jsonb_agg(to_jsonb(v) - 'product_id') from horsegpt.shop_variants v where v.product_id = p.id)))
               from horsegpt.shop_products p where p.shop_id = x.id),
             'codes', (select jsonb_agg(to_jsonb(c) - 'shop_id') from horsegpt.shop_codes c where c.shop_id = x.id),
             'orders', (select jsonb_agg(to_jsonb(o) - ids - array['shop_id', 'offline_key', 'note'] || jsonb_build_object('buyer', coalesce(o.buyer_name, horsegpt.display_name(o.buyer_id)),
                 'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from horsegpt.shop_order_lines i where i.order_id = o.id)))
               from horsegpt.shop_orders o where o.shop_id = x.id and o.placed_at is not null)))
      from horsegpt.shops x where x.owner_id = v_me), '[]'),
    'shop_orders_placed', coalesce((select jsonb_agg(to_jsonb(x) - ids - array['offline_key', 'code_id'] || jsonb_build_object('shop', (select s.name from horsegpt.shops s where s.id = x.shop_id),
        'items', (select jsonb_agg(to_jsonb(i) - 'order_id') from horsegpt.shop_order_lines i where i.order_id = x.id)))
      from horsegpt.shop_orders x where x.buyer_id = v_me), '[]'),
    'reorder_reminders', coalesce((select jsonb_agg(to_jsonb(x) - ids) from horsegpt.shop_reorders x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.market_my_data() from public, anon, authenticated;

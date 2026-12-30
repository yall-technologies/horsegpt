-- Auctions: a won lot opens a deal by itself, extra time on a late bid is a setting, a sale can have a video link, and a child can't bid. Also what the Marketplace does every minute.
-- Additive. Undo: supabase/undo/UNDO_20261226210400_horsegpt_market_auctions.sql

alter table horsegpt.auctions add column if not exists video_url text check (video_url ~ '^https://[^\s]{4,}$' and char_length(video_url) <= 300);

-- A child's ad, one still waiting for a parent, or one staff hid is never sold at an online sale, and a child doesn't run one.
create or replace function horsegpt.lot_ad_ok(p_listing uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.listings l where l.id = p_listing and l.hidden_at is null and l.held_at is null and not horsegpt.is_minor_account(l.seller_id) and horsegpt.ad_cleared(l.seller_id, l.parent_ok));
$$;
create or replace function horsegpt.guard_lot_ad()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.listing_id = old.listing_id and not (new.status = 'open' and old.status <> 'open') then return new; end if;
  if exists (select 1 from horsegpt.listings l where l.id = new.listing_id and horsegpt.is_minor_account(l.seller_id)) then raise exception 'HG_ADULTS_ONLY: a parent can sell this from their own account' using errcode = '42501'; end if;
  if not horsegpt.lot_ad_ok(new.listing_id) then raise exception 'HG_AD_DOWN: this ad can''t go in a sale' using errcode = '22023'; end if;
  return new;
end $$;
create trigger auction_lots_ad before insert or update on horsegpt.auction_lots for each row execute function horsegpt.guard_lot_ad();
create or replace function horsegpt.guard_sale_host()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op = 'INSERT' or (new.status = 'live' and old.status <> 'live')) and horsegpt.is_minor_account(new.host_id) then raise exception 'HG_ADULTS_ONLY: a parent can run a sale from their own account' using errcode = '42501'; end if;
  return new;
end $$;
create trigger auctions_host_age before insert or update on horsegpt.auctions for each row execute function horsegpt.guard_sale_host();

-- Everything timed: notices, offers that ran out, sales nobody reported a problem on, and reminders to buy again.
create or replace function horsegpt.market_minute_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  -- the seller turned 18 while their parent was asked: from here the two sides answer for themselves
  for r in update horsegpt.market_offers o set status = 'open', expires_at = now() + make_interval(hours => horsegpt.setting_int('offer_hours', 48)) where o.status = 'waiting_seller_parent' and o.expires_at > now() and not horsegpt.is_minor_account(o.seller_id) returning o.id, o.buyer_id, o.seller_id, o.from_buyer, o.listing_id loop
    perform horsegpt.notify(case when r.from_buyer then r.seller_id else r.buyer_id end, 'messages', 'offer_new', case when r.from_buyer then 'You are 18 now, so you answer this offer yourself' else 'No parent has to say yes any more. Accept the price again to open the deal' end, l.title, '/market/offers', null, 'market_offer', r.id) from horsegpt.listings l where l.id = r.listing_id;
    v_n := v_n + 1;
  end loop;
  -- nobody is linked to the seller any more, so nobody can say yes: the offer closes and the ad waits until a new parent is asked
  for r in update horsegpt.market_offers o set status = 'declined', answered_at = now() where o.status = 'waiting_seller_parent' and horsegpt.is_minor_account(o.seller_id) and not horsegpt.is_linked_parent(null, o.seller_id) returning o.id, o.buyer_id, o.seller_id, o.listing_id loop
    perform horsegpt.notify(w.who, 'messages', 'offer_no', case when w.who = r.seller_id then 'This offer is closed. You have no parent or guardian linked' else 'This offer is closed. The seller has no parent or guardian linked' end, l.title, '/market/offers', null, 'market_offer', r.id) from horsegpt.listings l, unnest(array[r.buyer_id, r.seller_id]) w(who) where l.id = r.listing_id;
    v_n := v_n + 1;
  end loop;
  perform set_config('horsegpt.market_parent', 'on', true);
  for r in update horsegpt.listings l set parent_ok = 'no_parent' where l.parent_ok in ('yes', 'waiting') and l.status = 'active' and horsegpt.is_minor_account(l.seller_id) and not horsegpt.is_linked_parent(null, l.seller_id) returning l.id, l.seller_id, l.title loop
    perform horsegpt.notify(r.seller_id, 'account', 'market_parent', 'Your ad is hidden. You have no parent or guardian linked', r.title, '/market/mine', null, 'listing', r.id);
    v_n := v_n + 1;
  end loop;
  perform set_config('horsegpt.market_parent', 'off', true);
  -- the parent never answered: both sides are told
  for r in update horsegpt.market_offers o set status = 'expired', answered_at = now() where o.id in (select x.id from horsegpt.market_offers x where x.status = 'waiting_seller_parent' and x.expires_at <= now() limit 200) returning o.id, o.buyer_id, o.seller_id, o.listing_id loop
    perform horsegpt.notify(w.who, 'messages', 'offer_expired', case when w.who = r.seller_id then 'The offer ran out before your parent or guardian answered' else 'The offer ran out before the seller''s parent or guardian answered' end, l.title, '/market/offers', null, 'market_offer', r.id) from horsegpt.listings l, unnest(array[r.buyer_id, r.seller_id]) w(who) where l.id = r.listing_id;
    v_n := v_n + 1;
  end loop;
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
end $$;

-- The minute job. New here: a won lot opens a deal, and the notices run after the auctions. The rest is unchanged.
CREATE OR REPLACE FUNCTION horsegpt.market_tick()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare r record; v_n int := 0; v_sold boolean; v_deal uuid;
begin
  perform set_config('horsegpt.allow_auction_system', 'on', true);
  for r in select l.id, l.auction_id, l.current_cents, l.bid_count, a.host_id, a.title, l.listing_id, l.lot_no, a.buyer_premium_pct,
                  (select rs.reserve_cents from horsegpt_lockbox.auction_reserves rs where rs.lot_id = l.id) reserve,
                  (select ld.bidder_id from horsegpt_lockbox.auction_leaders ld where ld.lot_id = l.id) leader
           from horsegpt.auction_lots l join horsegpt.auctions a on a.id = l.auction_id
           where l.status = 'open' and l.ends_at <= now() and a.status = 'live'
           for update of l skip locked loop
    v_sold := r.bid_count > 0 and (r.reserve is null or r.current_cents >= r.reserve) and horsegpt.lot_ad_ok(r.listing_id);
    update horsegpt.auction_lots set status = case when v_sold then 'sold' else 'passed' end where id = r.id;
    if v_sold and r.leader is not null then
      -- the winner and the seller finish it as a deal, at the winning price and the sale's buyer fee
      v_deal := null;
      begin
        v_deal := horsegpt.market_deal_open(r.listing_id, r.leader, round(r.current_cents * (1 + r.buyer_premium_pct / 100))::bigint, 'auction', null, r.id, null,
          r.title || ', lot ' || r.lot_no || case when r.buyer_premium_pct > 0 then '. The price includes the ' || trim_scale(r.buyer_premium_pct) || '% buyer fee' else '' end);
      exception when others then raise warning 'lot % has no deal: %', r.id, sqlerrm; end;
      perform set_config('horsegpt.allow_auction_system', 'on', true);
      perform horsegpt.notify(r.leader, 'messages', 'auction_won', 'You won a lot', r.title || case when v_deal is null then '. Contact the seller to pay.' else '. Open your deal to finish it.' end,
                              coalesce('/market/deals/' || v_deal, '/auctions/' || r.auction_id), null, 'auction_lot', r.id);
    end if;
    perform horsegpt.notify(r.host_id, 'messages', 'auction_lot_closed', case when v_sold then 'A lot sold' else 'A lot passed' end,
                            r.title, '/auctions/' || r.auction_id, null, 'auction_lot', r.id);
    v_n := v_n + 1;
  end loop;
  update horsegpt.auctions a set status = 'closed'
   where a.status = 'live' and a.ends_at <= now()
     and not exists (select 1 from horsegpt.auction_lots l where l.auction_id = a.id and l.status = 'open');
  perform set_config('horsegpt.allow_auction_system', 'off', true);
  perform set_config('horsegpt.allow_listing_system', 'on', true);
  update horsegpt.listings set status = 'expired' where status = 'active' and expires_at <= now();
  perform set_config('horsegpt.allow_listing_system', 'off', true);
  -- a problem in the notices never stops the auctions above
  begin
    v_n := v_n + horsegpt.market_minute_run();
  exception when others then raise warning 'marketplace notices: %', sqlerrm; end;
  return v_n;
end $$;

-- Bidding. New here: a child can't bid, and the extra time on a late bid is a setting. The rest is unchanged.
CREATE OR REPLACE FUNCTION horsegpt.place_bid(p_lot uuid, p_amount_cents bigint, p_max_cents bigint DEFAULT NULL::bigint)
 RETURNS TABLE(current_cents bigint, you_lead boolean, ends_at timestamp with time zone, reserve_met boolean, bid_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $$
declare
  v_me uuid := (select auth.uid());
  v_lot horsegpt.auction_lots%rowtype; v_a horsegpt.auctions%rowtype; v_seller uuid;
  v_lead horsegpt_lockbox.auction_leaders%rowtype; v_max bigint; v_min bigint; v_new bigint; v_no int; v_lead_no int;
  v_added int := 0; v_reserve bigint; v_outbid uuid;
begin
  if v_me is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS_ONLY: a parent can bid from their own account' using errcode = '42501'; end if;
  select * into v_lot from horsegpt.auction_lots l where l.id = p_lot for update;
  if not found then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select * into v_a from horsegpt.auctions a where a.id = v_lot.auction_id;
  if not horsegpt.can_view_auction(v_a.id) then raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023'; end if;
  select l.seller_id into v_seller from horsegpt.listings l where l.id = v_lot.listing_id;
  if v_a.host_id = v_me or v_seller = v_me or horsegpt.is_auction_host(v_a.id) then
    raise exception 'HG_OWN_LOT: you cannot bid on your own lot' using errcode = '22023';
  end if;
  if horsegpt.blocked_either(v_a.host_id) or horsegpt.blocked_either(v_seller) then
    raise exception 'HG_NOT_FOUND: no such lot' using errcode = '22023';
  end if;
  if not horsegpt.lot_ad_ok(v_lot.listing_id) then raise exception 'HG_LOT_CLOSED: this lot was taken out of the sale' using errcode = '22023'; end if;
  if v_a.status <> 'live' or now() < v_a.starts_at then
    raise exception 'HG_AUCTION_NOT_OPEN: bidding has not started' using errcode = '22023';
  end if;
  if v_lot.status <> 'open' or now() >= v_lot.ends_at then
    raise exception 'HG_LOT_CLOSED: bidding on this lot has ended' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.auction_bids b where b.bidder_id = v_me and not b.is_proxy
      and b.created_at > now() - interval '1 hour') >= horsegpt.setting_int('bids_per_hour', 60) then
    raise exception 'HG_RATE_LIMIT: % bids an hour; try again soon', horsegpt.setting_int('bids_per_hour', 60) using errcode = '54000';
  end if;
  v_min := case when v_lot.bid_count = 0 then v_lot.opening_cents else v_lot.current_cents + v_lot.increment_cents end;
  if p_amount_cents is null or p_amount_cents > 10000000000 then
    raise exception 'HG_BAD_AMOUNT: enter a bid' using errcode = '22023';
  end if;
  v_max := greatest(coalesce(p_max_cents, p_amount_cents), p_amount_cents);
  if v_max > 10000000000 then raise exception 'HG_BAD_AMOUNT: that maximum is too high' using errcode = '22023'; end if;

  -- bidder numbers per sale ("Bidder 3"); one lock per sale so numbers never repeat
  perform pg_advisory_xact_lock(hashtextextended('horsegpt.auction.' || v_a.id::text, 0));
  select b.bidder_no into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id and b.bidder_id = v_me;
  if v_no is null then
    select coalesce(max(b.bidder_no), 0) + 1 into v_no from horsegpt_lockbox.auction_bidders b where b.auction_id = v_a.id;
    insert into horsegpt_lockbox.auction_bidders (auction_id, bidder_id, bidder_no) values (v_a.id, v_me, v_no);
  end if;

  select * into v_lead from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot;
  if found and v_lead.bidder_id = v_me then
    -- already winning: only the maximum can go up (the price does not rise against yourself)
    if v_max <= v_lead.max_cents then
      raise exception 'HG_BID_TOO_LOW: you already lead with a higher maximum' using errcode = '22023';
    end if;
    update horsegpt_lockbox.auction_leaders set max_cents = v_max where lot_id = p_lot;
    insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents, is_proxy)
    values (p_lot, v_me, v_no, v_lot.current_cents, v_max, true);
    v_new := v_lot.current_cents;
  else
    if p_amount_cents < v_min then
      raise exception 'HG_BID_TOO_LOW: the lowest bid now is %', v_min using errcode = '22023';
    end if;
    if not found then
      v_new := p_amount_cents;
      insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
      values (p_lot, v_me, v_no, v_new, v_max);
      v_added := 1;
      insert into horsegpt_lockbox.auction_leaders (lot_id, bidder_id, max_cents) values (p_lot, v_me, v_max);
    else
      select b.bidder_no into v_lead_no from horsegpt_lockbox.auction_bidders b
       where b.auction_id = v_a.id and b.bidder_id = v_lead.bidder_id;
      if v_max > v_lead.max_cents then
        -- the old leader's proxy bids up to their maximum, then this bid takes the lead one step above it
        if v_lead.max_cents > v_lot.current_cents then
          insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
          values (p_lot, v_lead.bidder_id, v_lead_no, v_lead.max_cents, true);
          v_added := v_added + 1;
        end if;
        v_new := greatest(p_amount_cents, least(v_max, v_lead.max_cents + v_lot.increment_cents));
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, v_new, v_max);
        v_added := v_added + 1;
        v_outbid := v_lead.bidder_id;
        update horsegpt_lockbox.auction_leaders set bidder_id = v_me, max_cents = v_max where lot_id = p_lot;
      else
        -- the leader's maximum covers this bid: their proxy answers (ties go to the earlier bidder)
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, max_cents)
        values (p_lot, v_me, v_no, p_amount_cents, v_max);
        v_added := v_added + 1;
        v_new := least(v_lead.max_cents, v_max + v_lot.increment_cents);
        insert into horsegpt.auction_bids (lot_id, bidder_id, bidder_no, amount_cents, is_proxy)
        values (p_lot, v_lead.bidder_id, v_lead_no, v_new, true);
        v_added := v_added + 1;
      end if;
    end if;
  end if;

  -- a hidden reserve: once the leader's maximum reaches it, the price jumps to the reserve (as at a live sale)
  select r.reserve_cents into v_reserve from horsegpt_lockbox.auction_reserves r where r.lot_id = p_lot;
  if v_reserve is not null and v_new < v_reserve
     and (select ld.max_cents from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot) >= v_reserve then
    v_new := v_reserve;
  end if;

  perform set_config('horsegpt.allow_auction_system', 'on', true);
  update horsegpt.auction_lots l
     set current_cents = v_new, bid_count = l.bid_count + v_added,
         ends_at = greatest(l.ends_at, now() + make_interval(secs => horsegpt.setting_int('auction_overtime_seconds', 120)))
   where l.id = p_lot
  returning * into v_lot;
  if v_lot.ends_at > v_a.ends_at then
    update horsegpt.auctions set ends_at = v_lot.ends_at where id = v_a.id;
  end if;
  perform set_config('horsegpt.allow_auction_system', 'off', true);

  if v_outbid is not null then
    perform horsegpt.notify(v_outbid, 'messages', 'auction_outbid', 'You were outbid', v_a.title,
                            '/auctions/' || v_a.id, null, 'auction_lot', p_lot);
  end if;
  return query select v_lot.current_cents,
    (select ld.bidder_id = v_me from horsegpt_lockbox.auction_leaders ld where ld.lot_id = p_lot),
    v_lot.ends_at, v_reserve is null or v_lot.current_cents >= v_reserve, v_lot.bid_count;
end $$;

revoke all on function horsegpt.lot_ad_ok(uuid), horsegpt.guard_lot_ad(), horsegpt.guard_sale_host(), horsegpt.market_minute_run() from public, anon, authenticated;
grant execute on function horsegpt.market_minute_run() to service_role;

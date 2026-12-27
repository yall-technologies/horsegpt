-- The member's side: their store, orders that repeat, barn stock tied to store products, and the timed part, which starts switched off.
-- Undo: supabase/undo/UNDO_20261227020500_horsegpt_counter_members.sql

create function horsegpt.store_pick(p_shop uuid, p_shown boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_new boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('app_countertop') then raise exception 'HG_OFF: CounterTop' using errcode = '22023'; end if;
  if p_shop is null then delete from horsegpt.store_members where user_id = v_me; return; end if;
  if not horsegpt.can_see_shop(p_shop) then raise exception 'HG_NOT_FOUND: store' using errcode = '22023'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  v_new := not exists (select 1 from horsegpt.store_members m where m.user_id = v_me and m.shop_id = p_shop);
  insert into horsegpt.store_members (user_id, shop_id, shown) values (v_me, p_shop, coalesce(p_shown, true))
  on conflict (user_id) do update set shop_id = excluded.shop_id, shown = excluded.shown, created_at = case when v_new then now() else horsegpt.store_members.created_at end;
  -- the owner hears of a person once, however often they go back and forth
  if v_new then perform horsegpt.notify(s.owner_id, 'messages', 'store_member', horsegpt.safe_name(v_me) || ' picked your store', s.name, '/counter/accounts', v_me, 'shop', p_shop) from horsegpt.shops s
    where s.id = p_shop and not exists (select 1 from horsegpt.notifications n where n.user_id = s.owner_id and n.actor = v_me and n.kind = 'store_member' and n.ref_id = p_shop); end if;
end $$;

-- Who picked this store. The store sees everyone; other members see those who left themselves on the list.
create function horsegpt.store_members_list(p_shop uuid)
returns table (user_id uuid, name text, account_id uuid, since timestamptz, total bigint) language sql stable security definer set search_path = '' as $$
  select m.user_id, horsegpt.safe_name(m.user_id), case when w.mine then a.id end, m.created_at, count(*) over () from horsegpt.store_members m cross join lateral (select horsegpt.shop_is_mine(p_shop) mine) w
    left join horsegpt.store_accounts a on a.shop_id = m.shop_id and a.member_id = m.user_id
   where m.shop_id = p_shop and horsegpt.is_member() and horsegpt.flag_on('app_countertop') and horsegpt.account_active(m.user_id)
     and (w.mine or (m.shown and horsegpt.flag_on('store_members_shown') and horsegpt.can_see_shop(p_shop) and horsegpt.test_row_visible(m.user_id) and not horsegpt.blocked_either(m.user_id))) order by m.created_at desc limit 200;
$$;

-- What the member's own account at a store comes to.
create function horsegpt.store_my_owed(p_shop uuid)
returns table (account_id uuid, name text, owed_cents bigint, limit_cents bigint, exempt boolean, closed boolean) language sql stable security definer set search_path = '' as $$
  select a.id, a.name, horsegpt.store_owed(a.id), a.limit_cents, horsegpt.store_exempt(a.id) is not null, a.closed_at is not null from horsegpt.store_accounts a
   where a.shop_id = p_shop and a.member_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.flag_on('app_countertop');
$$;

-- What the member ordered in, and where their deliveries are.
create function horsegpt.store_my_specials(p_shop uuid)
returns table (id uuid, what text, qty integer, status text, due_on date, price_cents integer, deposit_cents integer) language sql stable security definer set search_path = '' as $$
  select x.id, x.what, x.qty, x.status, x.due_on, x.price_cents, x.deposit_cents from horsegpt.store_specials x join horsegpt.store_accounts a on a.id = x.account_id
   where x.shop_id = p_shop and a.member_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.flag_on('app_countertop') and x.status in ('ordered', 'arrived') order by x.created_at desc limit 50;
$$;

-- ---------- Repeat orders ----------
create function horsegpt.store_repeat_save(p_repeat uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid := p_repeat; v_shop uuid := nullif(p ->> 'shop', '')::uuid; v_every numeric := horsegpt.market_num(p ->> 'every_days'); v_next date := nullif(p ->> 'next_on', '')::date; v_auto boolean := coalesce((p ->> 'auto')::boolean, false); v_cap numeric := horsegpt.market_num(p ->> 'max_cents');
  v_zone uuid := nullif(p ->> 'zone', '')::uuid; v_acct boolean := coalesce((p ->> 'account')::boolean, false); v_max integer := horsegpt.setting_int('store_repeats_max', 20); v_lines jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not (horsegpt.flag_on('app_countertop') and horsegpt.flag_on('store_member_orders')) then raise exception 'HG_OFF: orders from stores' using errcode = '22023'; end if;
  if v_shop is null or not horsegpt.can_see_shop(v_shop) then raise exception 'HG_NOT_FOUND: store' using errcode = '22023'; end if;
  if horsegpt.shop_is_mine(v_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  if v_every is null or v_every not between 1 and 365 or v_every % 1 <> 0 or v_next is null or v_next not between current_date - 1 and current_date + 400 then raise exception 'HG_BAD_DAYS: how often, and when next?' using errcode = '22023'; end if;
  if v_auto and horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS_ONLY: orders that send themselves need an adult' using errcode = '42501'; end if;
  if v_auto and coalesce(v_cap, 0) < 1 then raise exception 'HG_NO_CAP: set the most it may cost' using errcode = '22023'; end if;
  if v_cap is not null and v_cap not between 1 and 1000000000 then raise exception 'HG_BAD_NUMBER: the most it may cost' using errcode = '22023'; end if;
  if v_acct and horsegpt.store_my_account(v_shop) is null then raise exception 'HG_NO_ACCOUNT: you have no open house account here' using errcode = '42501'; end if;
  if v_zone is not null and (not exists (select 1 from horsegpt.store_zones z where z.id = v_zone and z.shop_id = v_shop and not z.gone) or char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10) then raise exception 'HG_NO_ADDRESS: pick the area and write the address' using errcode = '22023'; end if;
  -- the shop's own pricing says whether these lines can be bought at all
  perform 1 from horsegpt.shop_basket(v_shop, p -> 'lines', null, false);
  select jsonb_agg(jsonb_build_object('variant', e ->> 'variant', 'qty', horsegpt.market_num(e ->> 'qty')::int)) into v_lines from jsonb_array_elements(p -> 'lines') e;
  if v_id is null then
    if (select count(*) from horsegpt.store_repeats r where r.user_id = v_me) >= v_max then raise exception 'HG_RATE_LIMIT: % repeat orders', v_max using errcode = '54000'; end if;
    insert into horsegpt.store_repeats (user_id, shop_id, name, lines, every_days, next_on) values (v_me, v_shop, 'My order', v_lines, v_every::int, v_next) returning id into v_id;
  end if;
  update horsegpt.store_repeats set shop_id = v_shop, name = coalesce(nullif(left(btrim(coalesce(p ->> 'name', '')), 80), ''), 'My order'), lines = v_lines, every_days = v_every::int, next_on = v_next, auto = v_auto, max_cents = v_cap::int, zone_id = v_zone, ship_to = case when v_zone is not null then left(btrim(p ->> 'ship_to'), 500) end,
    on_account = v_acct, paused = coalesce((p ->> 'paused')::boolean, false), told_on = null, problem = null where id = v_id and user_id = v_me;
  if not found then raise exception 'HG_NOT_FOUND: repeat order' using errcode = '22023'; end if;
  return v_id;
end $$;
create function horsegpt.store_repeat_drop(p_repeat uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.store_repeats where id = p_repeat and user_id = (select auth.uid()) and horsegpt.is_member();
  if not found then raise exception 'HG_NOT_FOUND: repeat order' using errcode = '22023'; end if;
end $$;

-- What a repeat order costs today, and sending it. The member asks through the two that check it is theirs; the timer uses the inner one after its own checks.
create function horsegpt.store_repeat_price(p_repeat uuid)
returns integer language plpgsql stable security definer set search_path = '' as $$
declare r horsegpt.store_repeats%rowtype;
begin
  select * into r from horsegpt.store_repeats where id = p_repeat and user_id = (select auth.uid());
  if r.id is null then raise exception 'HG_NOT_FOUND: repeat order' using errcode = '22023'; end if;
  return (select q.total_cents from horsegpt.store_quote(r.shop_id, r.lines, jsonb_build_object('zone', r.zone_id)) q);
end $$;

create function horsegpt.store_repeat_sent(p_repeat uuid, p_order uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.store_repeats set last_order_id = p_order, next_on = greatest(next_on, current_date) + every_days, told_on = null, problem = null where id = p_repeat;
$$;
create function horsegpt.store_repeat_send(p_repeat uuid, p_seen integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare r horsegpt.store_repeats%rowtype; v_order uuid;
begin
  select * into r from horsegpt.store_repeats where id = p_repeat and user_id = (select auth.uid()) for update;
  if r.id is null then raise exception 'HG_NOT_FOUND: repeat order' using errcode = '22023'; end if;
  v_order := horsegpt.shop_order_place(r.shop_id, r.lines, jsonb_build_object('zone', r.zone_id, 'ship_to', r.ship_to, 'account', r.on_account, 'seen_cents', p_seen));
  perform horsegpt.store_repeat_sent(r.id, v_order);
  return v_order;
end $$;

-- Whether a member may still buy at a store when nobody is signed in to ask: both accounts active, the store open, an adult, neither one blocked, and not the member's own store.
create function horsegpt.store_buyer_ok(p_who uuid, p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('market_shops') and not horsegpt.is_minor_account(p_who) and horsegpt.account_active(p_who) and exists (
    select 1 from horsegpt.shops s where s.id = p_shop and s.open and s.owner_id <> p_who and horsegpt.account_active(s.owner_id)
       and (not horsegpt.is_test_account(s.owner_id) or horsegpt.is_test_account(p_who))
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = p_who and b.blocked = s.owner_id) or (b.blocker = s.owner_id and b.blocked = p_who)));
$$;

-- ---------- Barn stock ----------
-- Which product fills a line of the member's barn stock. The barn's own rules say who can see that line.
create function horsegpt.store_link_save(p_item uuid, p_variant uuid, p_qty integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not exists (select 1 from horsegpt.inventory_items i where i.id = p_item and ((i.barn_id is null and i.created_by = v_me) or (i.barn_id is not null and horsegpt.barn_can(i.barn_id, 'edit')))) then raise exception 'HG_NOT_FOUND: stock' using errcode = '22023'; end if;
  if p_variant is null then delete from horsegpt.store_barn_links where item_id = p_item and user_id = v_me; return; end if;
  if p_qty is null or p_qty not between 1 and 9999 then raise exception 'HG_EMPTY: how many?' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.shop_variants v join horsegpt.shop_products x on x.id = v.product_id where v.id = p_variant and not v.gone and x.status = 'live' and horsegpt.can_see_shop(x.shop_id)) then raise exception 'HG_GONE: that is no longer sold' using errcode = '22023'; end if;
  insert into horsegpt.store_barn_links (item_id, user_id, variant_id, qty) values (p_item, v_me, p_variant, p_qty) on conflict (item_id, user_id) do update set variant_id = excluded.variant_id, qty = excluded.qty;
end $$;

-- ---------- The timed part ----------
-- Repeat orders that are due, and a reminder to the store on its statement day. Nobody is signed in here: the member is handed to the pricing and ordering functions by name,
-- after store_buyer_ok has checked what their own sign-in would have, and one that fails never stops the others.
create function horsegpt.store_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0; v_total integer; v_order uuid; v_why text;
begin
  if not (horsegpt.flag_on('app_countertop') and horsegpt.flag_on('store_timer')) then return 0; end if;
  if horsegpt.flag_on('store_member_orders') then
    for r in select x.*, s.name shop from horsegpt.store_repeats x join horsegpt.shops s on s.id = x.shop_id where not x.paused and x.next_on <= current_date and x.told_on is null and horsegpt.account_active(x.user_id) order by x.next_on limit 100 for update of x skip locked loop
      if not r.auto then
        update horsegpt.store_repeats set told_on = current_date where id = r.id;
        perform horsegpt.notify(r.user_id, 'messages', 'store_repeat', 'Time to send "' || r.name || '" to ' || r.shop || '?', 'Tap to look it over and send it.', '/my-store', null, 'store_repeat', r.id);
      else
        begin
          if not horsegpt.store_buyer_ok(r.user_id, r.shop_id) then raise exception 'HG_NOT_FOUND: shop' using errcode = '22023'; end if;
          select q.total_cents into v_total from horsegpt.store_quote_for(r.user_id, r.shop_id, r.lines, jsonb_build_object('zone', r.zone_id)) q;
          if v_total > r.max_cents then raise exception 'HG_OVER_CAP: it now costs $%', to_char(v_total / 100.0, 'FM999,999,990.00') using errcode = '22023'; end if;
          v_order := horsegpt.shop_order_place_for(r.user_id, r.shop_id, r.lines, jsonb_build_object('zone', r.zone_id, 'ship_to', r.ship_to, 'account', r.on_account, 'seen_cents', v_total));
          perform horsegpt.store_repeat_sent(r.id, v_order);
          perform horsegpt.notify(r.user_id, 'messages', 'store_repeat', 'We sent "' || r.name || '" to ' || r.shop, 'Total: $' || to_char(v_total / 100.0, 'FM999,999,990.00'), '/my-store', null, 'store_repeat', r.id);
        exception when others then
          v_why := left(sqlerrm, 300);
          update horsegpt.store_repeats set paused = true, problem = v_why where id = r.id;
          perform horsegpt.notify(r.user_id, 'messages', 'store_repeat', 'We didn''t send "' || r.name || '" to ' || r.shop, 'It is on hold until you look at it.', '/my-store', null, 'store_repeat', r.id);
        end;
      end if;
      v_n := v_n + 1;
    end loop;
  end if;
  if horsegpt.flag_on('store_house_accounts') then
    -- On a store's statement day its owner is told once how many accounts have something new. Sending stays with a person who has the right to the books.
    for r in select t.id, s.id shop_id, s.owner_id, s.name, w.n from horsegpt.store_setup t join horsegpt.shops s on s.id = t.shop_id
              cross join lateral (select count(distinct a.id) n from horsegpt.store_accounts a join horsegpt.store_entries e on e.account_id = a.id left join horsegpt.client_invoices i on i.id = e.invoice_id
                                   where a.shop_id = s.id and e.kind = 'charge' and not e.voided and (i.id is null or i.status = 'void')) w
              where t.statement_day = extract(day from current_date)::int and t.told_on is distinct from current_date and w.n > 0 and horsegpt.account_active(s.owner_id) order by t.id limit 200 loop
      update horsegpt.store_setup set told_on = current_date where id = r.id;
      perform horsegpt.notify(r.owner_id, 'messages', 'store_statement', 'Statement day: ' || r.n || case when r.n = 1 then ' account' else ' accounts' end || ' to bill', r.name || '. Tap to send them all.', '/counter/accounts', null, 'shop', r.shop_id);
      v_n := v_n + 1;
    end loop;
  end if;
  return v_n;
end $$;

-- The Marketplace's minute job also runs the timed part above. Nothing else in it changes.
create or replace function horsegpt.market_minute_run()
returns integer language plpgsql security definer set search_path = '' as $$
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
  return v_n + horsegpt.shop_reminders_run() + horsegpt.market_alerts_run() + horsegpt.store_run();
end $$;

revoke all on function horsegpt.store_pick(uuid, boolean), horsegpt.store_members_list(uuid), horsegpt.store_my_owed(uuid), horsegpt.store_my_specials(uuid), horsegpt.store_repeat_save(uuid, p jsonb), horsegpt.store_repeat_drop(uuid), horsegpt.store_repeat_price(uuid), horsegpt.store_repeat_send(uuid, integer), horsegpt.store_link_save(uuid, uuid, integer), horsegpt.store_repeat_sent(uuid, uuid), horsegpt.store_buyer_ok(uuid, uuid), horsegpt.store_run() from public, anon, authenticated;
grant execute on function horsegpt.store_pick(uuid, boolean), horsegpt.store_members_list(uuid), horsegpt.store_my_owed(uuid), horsegpt.store_my_specials(uuid), horsegpt.store_repeat_save(uuid, p jsonb), horsegpt.store_repeat_drop(uuid), horsegpt.store_repeat_price(uuid), horsegpt.store_repeat_send(uuid, integer), horsegpt.store_link_save(uuid, uuid, integer) to authenticated;
grant execute on function horsegpt.store_run() to service_role;

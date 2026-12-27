-- Things ordered in for one buyer with a deposit, delivery areas, and the delivery day with a photo at each stop.
-- Undo: supabase/undo/UNDO_20261227020400_horsegpt_counter_orders.sql

create function horsegpt.store_special_save(p_shop uuid, p_special uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_special; v_acct uuid := nullif(p ->> 'account', '')::uuid; v_price numeric := horsegpt.market_num(p ->> 'price_cents'); v_qty numeric := coalesce(horsegpt.market_num(p ->> 'qty'), 1); v_dep numeric := coalesce(horsegpt.market_num(p ->> 'deposit_cents'), 0); v_how text := nullif(p ->> 'deposit_how', ''); v_buyer text := nullif(left(btrim(coalesce(p ->> 'buyer', '')), 120), '');
begin
  perform horsegpt.store_must(p_shop);
  if v_acct is not null then
    select coalesce(v_buyer, a.name) into v_buyer from horsegpt.store_accounts a where a.id = v_acct and a.shop_id = p_shop;
    if not found then raise exception 'HG_NO_ACCOUNT: that house account is not at this store' using errcode = '22023'; end if;
  end if;
  if v_buyer is null then raise exception 'HG_BAD_NAME: who is it for?' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p ->> 'what', ''))) not between 2 and 200 then raise exception 'HG_EMPTY: what are you ordering in?' using errcode = '22023'; end if;
  if v_price is null or v_price not between 0 and 100000000 or v_qty not between 1 and 9999 or v_qty % 1 <> 0 or v_price * v_qty > 1000000000 then raise exception 'HG_NO_PRICE: check the price and how many' using errcode = '22023'; end if;
  if v_dep not between 0 and v_price * v_qty then raise exception 'HG_BAD_DEPOSIT: a deposit is never more than the price' using errcode = '22023'; end if;
  if v_dep > 0 and (v_how is null or v_how not in ('cash', 'check', 'card', 'other')) then raise exception 'HG_BAD_KIND: how they paid' using errcode = '22023'; end if;
  if v_id is null then insert into horsegpt.store_specials (shop_id, buyer, what, price_cents, created_by) values (p_shop, v_buyer, btrim(p ->> 'what'), 0, (select auth.uid())) returning id into v_id; end if;
  update horsegpt.store_specials x set account_id = v_acct, buyer = v_buyer, phone = nullif(left(btrim(coalesce(p ->> 'phone', '')), 40), ''), what = btrim(p ->> 'what'), qty = v_qty::int, price_cents = v_price::int, taxable = coalesce((p ->> 'taxable')::boolean, true),
    deposit_cents = v_dep::int, deposit_how = case when v_dep > 0 then v_how end, vendor = nullif(left(btrim(coalesce(p ->> 'vendor', '')), 120), ''), due_on = nullif(p ->> 'due_on', '')::date, note = nullif(left(btrim(coalesce(p ->> 'note', '')), 500), '') where x.id = v_id and x.shop_id = p_shop and x.status in ('ordered', 'arrived');
  if not found then raise exception 'HG_BAD_STEP: special order' using errcode = '22023'; end if;
  return v_id;
end $$;

-- Moves a special order along: it came in, it was picked up (which rings up the sale, less the deposit), or it was called off.
create function horsegpt.store_special_step(p_special uuid, p_to text, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare x horsegpt.store_specials%rowtype; v_member uuid; v_order uuid; v_items bigint; v_exempt text; v_tries integer; v_shop text;
begin
  select * into x from horsegpt.store_specials where id = p_special for update;
  if x.id is null then raise exception 'HG_NOT_FOUND: special order' using errcode = '22023'; end if;
  perform horsegpt.store_must(x.shop_id);
  if p_to is null or not ((x.status = 'ordered' and p_to in ('arrived', 'done', 'cancelled')) or (x.status = 'arrived' and p_to in ('ordered', 'done', 'cancelled'))) then raise exception 'HG_BAD_STEP: special order' using errcode = '22023'; end if;
  select a.member_id into v_member from horsegpt.store_accounts a where a.id = x.account_id;
  select s.name into v_shop from horsegpt.shops s where s.id = x.shop_id;
  if p_to = 'done' then
    v_items := x.price_cents::bigint * x.qty;
    v_exempt := horsegpt.store_exempt(x.account_id);
    -- a sale undone at the till can be rung up again, under a new key
    select count(*) into v_tries from horsegpt.shop_orders o where o.shop_id = x.shop_id and o.offline_key like 'special-' || x.id || '-%';
    v_order := horsegpt.shop_booth_sale(x.shop_id, 'special-' || x.id || '-' || v_tries, jsonb_build_array(jsonb_build_object('title', x.what, 'qty', x.qty, 'price_cents', x.price_cents)),
      jsonb_build_object('how', coalesce(p ->> 'how', 'cash'), 'buyer', x.buyer, 'account', case when coalesce((p ->> 'charge')::boolean, false) then x.account_id end, 'exempt', v_exempt, 'deposit_cents', x.deposit_cents,
        'tax_cents', case when v_exempt is null and x.taxable then horsegpt.store_tax(x.shop_id, v_items, v_items, 0) else 0 end));
  end if;
  update horsegpt.store_specials set status = p_to, order_id = v_order, deposit_back = p_to = 'cancelled' and coalesce((p ->> 'deposit_back')::boolean, false) where id = x.id;
  if p_to = 'arrived' and v_member is not null then perform horsegpt.notify(v_member, 'messages', 'store_special', 'What you ordered is in', v_shop || ': ' || x.what, '/my-store', (select auth.uid()), 'store_special', x.id); end if;
  return v_order;
end $$;

create function horsegpt.store_zone_save(p_shop uuid, p_zone uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_zone; v_fee numeric := coalesce(horsegpt.market_num(p ->> 'fee_cents'), 0); v_min numeric := coalesce(horsegpt.market_num(p ->> 'min_cents'), 0); v_days integer[]; v_max integer := horsegpt.setting_int('store_zones_max', 30);
begin
  perform horsegpt.store_must(p_shop);
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 1 and 80 then raise exception 'HG_BAD_NAME: name the area' using errcode = '22023'; end if;
  if v_fee not between 0 and 10000000 or v_min not between 0 and 100000000 then raise exception 'HG_BAD_NUMBER: check the fee and the smallest order' using errcode = '22023'; end if;
  select coalesce(array_agg(distinct d::int order by d::int), '{}') into v_days from jsonb_array_elements_text(case when jsonb_typeof(p -> 'days') = 'array' then p -> 'days' else '[]'::jsonb end) d where d ~ '^[0-6]$';
  if v_id is null then
    if (select count(*) from horsegpt.store_zones z where z.shop_id = p_shop and not z.gone) >= v_max then raise exception 'HG_RATE_LIMIT: % delivery areas in a store', v_max using errcode = '54000'; end if;
    insert into horsegpt.store_zones (shop_id, name) values (p_shop, btrim(p ->> 'name')) returning id into v_id;
  end if;
  update horsegpt.store_zones set name = btrim(p ->> 'name'), fee_cents = v_fee::int, min_cents = v_min::int, days = v_days, gone = coalesce((p ->> 'gone')::boolean, false) where id = v_id and shop_id = p_shop;
  if not found then raise exception 'HG_NOT_FOUND: area' using errcode = '22023'; end if;
  return v_id;
end $$;

-- ---------- Delivery day ----------
-- Orders that need taking out and are on no day yet.
create function horsegpt.store_to_deliver(p_shop uuid)
returns table (order_id uuid, number integer, buyer text, ship_to text, deliver_on date, zone text, items text, note text) language sql stable security definer set search_path = '' as $$
  select o.id, o.number, coalesce(o.buyer_name, horsegpt.safe_name(o.buyer_id)), o.ship_to, o.deliver_on, z.name, (select string_agg(l.qty || ' x ' || l.title, ', ') from horsegpt.shop_order_lines l where l.order_id = o.id), o.note
    from horsegpt.shop_orders o join horsegpt.store_zones z on z.id = o.zone_id where o.shop_id = p_shop and horsegpt.store_can(p_shop) and o.kind = 'online' and o.status in ('new', 'ready', 'sent') and not exists (select 1 from horsegpt.store_stops t where t.order_id = o.id and t.missed is null) order by o.deliver_on nulls last, o.created_at limit 500;
$$;

create function horsegpt.store_stop_add(p_shop uuid, p_day date, p_order uuid, p_lat double precision, p_lng double precision)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_route uuid; v_id uuid; v_max integer := horsegpt.setting_int('store_stops_max', 60); v_here boolean := p_lat between -90 and 90 and p_lng between -180 and 180;
begin
  perform horsegpt.store_must(p_shop);
  if not horsegpt.flag_on('store_deliveries') then raise exception 'HG_OFF: delivery' using errcode = '22023'; end if;
  if p_day is null or p_day not between current_date - 1 and current_date + 365 then raise exception 'HG_BAD_DAY: pick a day from today on' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.shop_orders o where o.id = p_order and o.shop_id = p_shop and o.zone_id is not null and o.kind = 'online' and o.status in ('new', 'ready', 'sent')) then raise exception 'HG_NOT_FOUND: order' using errcode = '22023'; end if;
  insert into horsegpt.store_routes as r (shop_id, on_day) values (p_shop, p_day) on conflict (shop_id, on_day) do update set on_day = excluded.on_day returning r.id into v_route;
  if (select count(*) from horsegpt.store_stops t where t.route_id = v_route) >= v_max then raise exception 'HG_RATE_LIMIT: % stops in a day', v_max using errcode = '54000'; end if;
  insert into horsegpt.store_stops as t (route_id, order_id, place, lat, lng) values (v_route, p_order, coalesce((select max(y.place) + 1 from horsegpt.store_stops y where y.route_id = v_route), 0), case when v_here then p_lat end, case when v_here then p_lng end)
  on conflict (order_id) do update set route_id = excluded.route_id, place = excluded.place, lat = excluded.lat, lng = excluded.lng, missed = null where t.done_at is null returning t.id into v_id;
  if v_id is null then raise exception 'HG_BAD_STEP: already delivered' using errcode = '22023'; end if;
  update horsegpt.shop_orders set deliver_on = p_day where id = p_order;
  return v_id;
end $$;

create function horsegpt.store_stop_mine(p_stop uuid)
returns horsegpt.store_stops language plpgsql security definer set search_path = '' as $$
declare t horsegpt.store_stops%rowtype; v_shop uuid;
begin
  select * into t from horsegpt.store_stops where id = p_stop for update;
  select r.shop_id into v_shop from horsegpt.store_routes r where r.id = t.route_id;
  if v_shop is null then raise exception 'HG_NOT_FOUND: stop' using errcode = '22023'; end if;
  perform horsegpt.store_must(v_shop);
  return t;
end $$;

-- One earlier or one later on the day, or off the day.
create function horsegpt.store_stop_shift(p_stop uuid, p_by integer)
returns void language plpgsql security definer set search_path = '' as $$
declare t horsegpt.store_stops%rowtype := horsegpt.store_stop_mine(p_stop); v_other uuid;
begin
  if t.done_at is not null then raise exception 'HG_BAD_STEP: already delivered' using errcode = '22023'; end if;
  if p_by = 0 then delete from horsegpt.store_stops where id = t.id; return; end if;
  -- numbered again first, so two stops never share a place
  update horsegpt.store_stops s set place = n.nth from (select y.id, row_number() over (order by y.place, y.id)::int nth from horsegpt.store_stops y where y.route_id = t.route_id) n where s.id = n.id;
  select * into t from horsegpt.store_stops where id = t.id;
  select s.id into v_other from horsegpt.store_stops s where s.route_id = t.route_id and s.place = t.place + sign(p_by)::int;
  if v_other is null then return; end if;
  update horsegpt.store_stops set place = t.place where id = v_other;
  update horsegpt.store_stops set place = t.place + sign(p_by)::int where id = t.id;
end $$;

-- Everything on the day is on the truck: the buyers are told once.
create function horsegpt.store_day_go(p_shop uuid, p_day date)
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  perform horsegpt.store_must(p_shop);
  for r in select o.id, o.number, o.deal_id, o.buyer_id, s.name from horsegpt.store_stops t join horsegpt.store_routes d on d.id = t.route_id join horsegpt.shop_orders o on o.id = t.order_id join horsegpt.shops s on s.id = o.shop_id where d.shop_id = p_shop and d.on_day = p_day and t.done_at is null and t.missed is null and o.status in ('new', 'ready') order by t.place loop
    perform horsegpt.shop_order_move(r.id, 'sent', r.name, null);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- What the store writes to a buyer under 18, their linked parents read too, in the same words.
-- Left at the gate, with a photo; or nobody could be reached, with why. A missed stop goes back in the pile for another day.
create function horsegpt.store_stop_done(p_stop uuid, p_proof text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare t horsegpt.store_stops%rowtype := horsegpt.store_stop_mine(p_stop); o horsegpt.shop_orders%rowtype; v_proof text := nullif(btrim(coalesce(p_proof, '')), ''); v_name text; v_said text;
begin
  if t.done_at is not null then raise exception 'HG_BAD_STEP: already delivered' using errcode = '22023'; end if;
  if v_proof is not null and (v_proof not like (select auth.uid())::text || '/%' or char_length(v_proof) > 300) then raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023'; end if;
  update horsegpt.store_stops set done_at = now(), done_by = (select auth.uid()), proof_path = v_proof, note = nullif(left(btrim(coalesce(p_note, '')), 500), ''), missed = null where id = t.id;
  select * into o from horsegpt.shop_orders where id = t.order_id for update;
  select s.name into v_name from horsegpt.shops s where s.id = o.shop_id;
  update horsegpt.shop_orders set status = case when o.deal_id is null then 'done' else 'sent' end where id = o.id and status in ('new', 'ready', 'sent');
  update horsegpt.tradingpost_orders set handed_at = coalesce(handed_at, now()) where id = o.deal_id;
  v_said := v_name || ', order ' || o.number || coalesce('. ' || nullif(left(btrim(coalesce(p_note, '')), 500), ''), '');
  perform horsegpt.notify(o.buyer_id, 'messages', 'shop_order', 'Your order was delivered', v_said, '/my-store', (select auth.uid()), 'shop_order', o.id);
  if horsegpt.is_minor_account(o.buyer_id) then perform horsegpt.market_tell_parents(o.buyer_id, 'Your child''s order was delivered', '/market/parent', o.id, v_said); end if;
end $$;
create function horsegpt.store_stop_missed(p_stop uuid, p_why text)
returns void language plpgsql security definer set search_path = '' as $$
declare t horsegpt.store_stops%rowtype := horsegpt.store_stop_mine(p_stop); o horsegpt.shop_orders%rowtype; v_said text;
begin
  if t.done_at is not null then raise exception 'HG_BAD_STEP: already delivered' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_why, ''))) < 2 then raise exception 'HG_EMPTY: say why' using errcode = '22023'; end if;
  update horsegpt.store_stops set missed = left(btrim(p_why), 300) where id = t.id;
  select * into o from horsegpt.shop_orders where id = t.order_id;
  select s.name || ', order ' || o.number || ': ' || left(btrim(p_why), 300) into v_said from horsegpt.shops s where s.id = o.shop_id;
  perform horsegpt.notify(o.buyer_id, 'messages', 'shop_order', 'We couldn''t deliver your order today', v_said, '/my-store', (select auth.uid()), 'shop_order', o.id);
  if horsegpt.is_minor_account(o.buyer_id) then perform horsegpt.market_tell_parents(o.buyer_id, 'Your child''s order couldn''t be delivered today', '/market/parent', o.id, v_said); end if;
end $$;

create function horsegpt.store_day(p_shop uuid, p_day date)
returns table (id uuid, order_id uuid, number integer, place integer, buyer text, ship_to text, lat double precision, lng double precision, items text, order_note text, status text, on_account boolean, paid boolean, total_cents integer, done_at timestamptz, proof_path text, note text, missed text) language sql stable security definer set search_path = '' as $$
  select t.id, o.id, o.number, t.place, coalesce(o.buyer_name, horsegpt.safe_name(o.buyer_id)), o.ship_to, t.lat, t.lng, (select string_agg(l.qty || ' x ' || l.title, ', ') from horsegpt.shop_order_lines l where l.order_id = o.id), o.note, o.status, o.account_id is not null, o.paid, o.total_cents, t.done_at, t.proof_path, t.note, t.missed
    from horsegpt.store_stops t join horsegpt.store_routes d on d.id = t.route_id join horsegpt.shop_orders o on o.id = t.order_id where d.shop_id = p_shop and d.on_day = p_day and horsegpt.store_can(p_shop) order by t.place, t.id;
$$;

-- The photo at a stop opens to the store and to the buyer it was left for, nobody else.
create function horsegpt.store_proof_visible(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.store_stops t where t.proof_path = p_name and horsegpt.can_see_shop_order(t.order_id));
$$;
create or replace function horsegpt.listing_photo_visible(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
    or exists (select 1 from horsegpt.listings l where l.seller_id::text = split_part(p_name, '/', 1) and l.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_view_listing(l.id))
    or exists (select 1 from horsegpt.shops s where s.logo_path = p_name and horsegpt.can_see_shop(s.id))
    or exists (select 1 from horsegpt.shop_products x where x.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_see_shop(x.shop_id) and (x.status = 'live' or horsegpt.shop_is_mine(x.shop_id)))
    or horsegpt.store_proof_visible(p_name));
$$;

revoke all on function horsegpt.store_special_save(uuid, uuid, p jsonb), horsegpt.store_special_step(uuid, text, p jsonb), horsegpt.store_zone_save(uuid, uuid, p jsonb), horsegpt.store_to_deliver(uuid), horsegpt.store_stop_add(uuid, date, uuid, double precision, double precision), horsegpt.store_stop_mine(uuid), horsegpt.store_stop_shift(uuid, integer), horsegpt.store_day_go(uuid, date), horsegpt.store_stop_done(uuid, text, text), horsegpt.store_stop_missed(uuid, text), horsegpt.store_day(uuid, date), horsegpt.store_proof_visible(text) from public, anon, authenticated;
grant execute on function horsegpt.store_special_save(uuid, uuid, p jsonb), horsegpt.store_special_step(uuid, text, p jsonb), horsegpt.store_zone_save(uuid, uuid, p jsonb), horsegpt.store_to_deliver(uuid), horsegpt.store_stop_add(uuid, date, uuid, double precision, double precision), horsegpt.store_stop_shift(uuid, integer), horsegpt.store_day_go(uuid, date), horsegpt.store_stop_done(uuid, text, text), horsegpt.store_stop_missed(uuid, text), horsegpt.store_day(uuid, date) to authenticated;

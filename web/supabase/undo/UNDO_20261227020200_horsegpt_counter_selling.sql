-- Undo of 20261227020200_horsegpt_counter_selling.sql. Put the older web version back first. What members saved in the new tables goes with them.
drop trigger if exists store_order_ended on horsegpt.shop_orders;
CREATE OR REPLACE FUNCTION horsegpt.shop_basket(p_shop uuid, p_lines jsonb, p_code text, p_ship boolean)
 RETURNS TABLE(items_cents integer, off_cents integer, ship_cents integer, total_cents integer, code_id uuid)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_items bigint; v_off bigint := 0; v_ship integer := 0; c horsegpt.shop_codes%rowtype; s horsegpt.shops%rowtype; v_n integer;
begin
  if not horsegpt.can_see_shop(p_shop) then raise exception 'HG_NOT_FOUND: shop' using errcode = '22023'; end if;
  select * into s from horsegpt.shops where id = p_shop;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'HG_EMPTY: the basket is empty' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) e where coalesce(horsegpt.market_num(e ->> 'qty'), 0) not between 1 and 9999 or horsegpt.market_num(e ->> 'qty') % 1 <> 0) then raise exception 'HG_EMPTY: how many?' using errcode = '22023'; end if;
  select sum(v.price_cents::bigint * horsegpt.market_num(e ->> 'qty')::int), count(v.id)::int into v_items, v_n from jsonb_array_elements(p_lines) e left join horsegpt.shop_variants v on v.id = (e ->> 'variant')::uuid and not v.gone
    and exists (select 1 from horsegpt.shop_products x where x.id = v.product_id and x.shop_id = p_shop and x.status = 'live');
  if v_n <> jsonb_array_length(p_lines) then raise exception 'HG_GONE: something in the basket is no longer sold' using errcode = '22023'; end if;
  if nullif(btrim(coalesce(p_code, '')), '') is not null then
    select * into c from horsegpt.shop_codes x where x.shop_id = p_shop and x.code = upper(btrim(p_code)) and not x.off and (x.ends_at is null or x.ends_at > now()) and (x.uses_max is null or x.uses < x.uses_max);
    if c.id is null then raise exception 'HG_BAD_CODE: that code does not work' using errcode = '22023'; end if;
    v_off := least(v_items, coalesce(c.cents_off, round(v_items * c.percent_off / 100.0)::bigint));
  end if;
  if p_ship then
    if not s.ships then raise exception 'HG_NO_SHIP: this shop does not ship' using errcode = '22023'; end if;
    v_ship := case when s.free_ship_cents is not null and v_items - v_off >= s.free_ship_cents then 0 else s.ship_cents end;
  end if;
  if v_items > 1000000000 then raise exception 'HG_BAD_OFFER: that is too much for one order' using errcode = '22023'; end if;
  return query select v_items::int, v_off::int, v_ship, (v_items - v_off + v_ship)::int, c.id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.shop_booth_sale(p_shop uuid, p_key text, p_lines jsonb, p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid; v_no integer; v_at timestamptz := least(coalesce(nullif(p ->> 'sold_at', '')::timestamptz, now()), now()); v_how text := coalesce(p ->> 'how', 'cash'); v_total bigint;
begin
  if not horsegpt.shop_is_mine(p_shop) then raise exception 'HG_NOT_YOURS: shop' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_booth') then raise exception 'HG_OFF: booth sales' using errcode = '22023'; end if;
  if v_how not in ('cash', 'check', 'other') or p_key !~ '^[A-Za-z0-9-]{8,60}$' then raise exception 'HG_BAD_KIND: how they paid' using errcode = '22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'HG_EMPTY: the basket is empty' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) e where coalesce(horsegpt.market_num(e ->> 'qty'), 0) not between 1 and 9999 or horsegpt.market_num(e ->> 'qty') % 1 <> 0) then raise exception 'HG_EMPTY: how many?' using errcode = '22023'; end if;
  perform 1 from horsegpt.shops where id = p_shop for update;
  select o.id into v_id from horsegpt.shop_orders o where o.shop_id = p_shop and o.offline_key = p_key;
  if v_id is not null then return v_id; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_name, sold_by, kind, status, paid, pay_how, items_cents, total_cents, offline_key, placed_at, sold_at, note)
  values (p_shop, v_no, nullif(left(btrim(coalesce(p ->> 'buyer', '')), 120), ''), (select auth.uid()), 'booth', 'done', true, v_how, 0, 0, p_key, now(), greatest(v_at, now() - interval '30 days'), nullif(left(btrim(coalesce(p ->> 'note', '')), 500), '')) returning id into v_id;
  insert into horsegpt.shop_order_lines (order_id, product_id, variant_id, title, qty, price_cents)
  select v_id, x.product_id, x.variant_id, coalesce(nullif(left(btrim(coalesce(e ->> 'title', '')), 200), ''), x.title, 'An item'), horsegpt.market_num(e ->> 'qty')::int,
         case when horsegpt.market_num(e ->> 'price_cents') between 0 and 100000000 then horsegpt.market_num(e ->> 'price_cents')::int else coalesce(x.price_cents, 0) end
    from jsonb_array_elements(p_lines) e
    left join lateral (select y.id product_id, v.id variant_id, v.price_cents, y.title || case when v.label <> '' then ' (' || v.label || ')' else '' end title
                         from horsegpt.shop_variants v join horsegpt.shop_products y on y.id = v.product_id where v.id::text = lower(e ->> 'variant') and y.shop_id = p_shop) x on true;
  select sum(l.price_cents::bigint * l.qty) into v_total from horsegpt.shop_order_lines l where l.order_id = v_id;
  if v_total > 1000000000 then raise exception 'HG_BAD_OFFER: that is too much for one order' using errcode = '22023'; end if;
  update horsegpt.shop_orders set items_cents = v_total, total_cents = v_total where id = v_id;
  perform horsegpt.shop_take_stock(v_id, false);
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); s horsegpt.shops%rowtype; b record; v_id uuid; v_ship boolean := coalesce((p ->> 'ship')::boolean, false); v_max integer := horsegpt.setting_int('shop_orders_per_day', 30); v_minor boolean := horsegpt.is_minor_account(v_me); v_card boolean := coalesce((p ->> 'card')::boolean, false); v_no integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if v_card and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if v_minor and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  select * into b from horsegpt.shop_basket(p_shop, p_lines, p ->> 'code', v_ship);
  select * into s from horsegpt.shops where id = p_shop for update;
  if not s.open then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if not v_ship and not s.pickup then raise exception 'HG_NO_PICKUP: this shop only ships' using errcode = '22023'; end if;
  if v_ship and char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10 then raise exception 'HG_NO_ADDRESS: write the address to send it to' using errcode = '22023'; end if;
  if horsegpt.market_num(p ->> 'seen_cents') <> b.total_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  if btrim(coalesce(p ->> 'note', '')) <> '' and horsegpt.market_quiet_me(v_me, s.owner_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if b.total_cents < 1 then v_card := false; end if;
  if (select count(*) from horsegpt.shop_orders o where o.buyer_id = v_me and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % orders a day', v_max using errcode = '54000'; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_id, kind, status, pay_how, pickup, ship_to, note, items_cents, off_cents, ship_cents, total_cents, code_id)
  values (p_shop, v_no, v_me, 'online', case when v_minor then 'waiting_parent' else 'new' end, case when v_card then 'card' else 'direct' end, not v_ship, case when v_ship then left(btrim(p ->> 'ship_to'), 500) end, nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), b.items_cents, b.off_cents, b.ship_cents, b.total_cents, b.code_id) returning id into v_id;
  perform horsegpt.shop_add_lines(v_id, p_lines);
  if v_minor then
    if horsegpt.market_tell_parents(v_me, 'Your child wants to order from ' || s.name || '. Say yes or no', '/market/parent', v_id) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  else perform horsegpt.shop_order_start(v_id); end if;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.shop_order_start(p_order uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare o horsegpt.shop_orders%rowtype; s horsegpt.shops%rowtype; v_deal uuid := gen_random_uuid();
begin
  select * into o from horsegpt.shop_orders where id = p_order;
  select * into s from horsegpt.shops where id = o.shop_id;
  perform horsegpt.shop_take_stock(p_order, true);
  if o.code_id is not null then
    update horsegpt.shop_codes set uses = uses + 1 where id = o.code_id and (uses_max is null or uses < uses_max);
    if not found then raise exception 'HG_BAD_CODE: that code does not work' using errcode = '22023'; end if;
  end if;
  if o.total_cents > 0 then
    insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, kind, terms) values (v_deal, s.owner_id, o.buyer_id, o.total_cents, 'open', 'deal-' || v_deal, 'shop', s.name || ', order ' || o.number);
  else v_deal := null; end if;
  update horsegpt.shop_orders set status = 'new', placed_at = now(), deal_id = v_deal, paid = v_deal is null where id = p_order;
  perform horsegpt.notify(s.owner_id, 'messages', 'shop_order', 'New order ' || o.number || ': $' || to_char(o.total_cents / 100.0, 'FM999,999,990.00'), s.name, '/shop/manage', o.buyer_id, 'shop_order', p_order);
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.shop_take_stock(p_order uuid, p_strict boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r record; v_owner uuid; v_stock integer; v_low integer := horsegpt.setting_int('shop_low_stock', 3);
begin
  select s.owner_id into v_owner from horsegpt.shops s join horsegpt.shop_orders o on o.shop_id = s.id where o.id = p_order;
  for r in select l.id, l.variant_id, l.qty, l.title from horsegpt.shop_order_lines l where l.order_id = p_order and l.variant_id is not null order by l.variant_id, l.id loop
    select v.stock into v_stock from horsegpt.shop_variants v where v.id = r.variant_id for update;
    if v_stock is null then continue; end if;
    if p_strict and v_stock < r.qty then raise exception 'HG_SOLD_OUT: %', r.title using errcode = '22023'; end if;
    -- a booth sale can go past the count; only what was really there comes off, and only that goes back
    update horsegpt.shop_order_lines set taken = least(v_stock, r.qty) where id = r.id;
    update horsegpt.shop_variants v set stock = v_stock - least(v_stock, r.qty) where v.id = r.variant_id;
    update horsegpt.shop_variants v set low_told_at = now() where v.id = r.variant_id and v.stock <= v_low and v.low_told_at is null;
    if found then perform horsegpt.notify(v_owner, 'messages', 'shop_low', 'Running low', r.title, '/shop/manage', null, 'shop_order', p_order); end if;
  end loop;
end $function$;
drop function if exists
  horsegpt.shop_basket_sum(uuid,jsonb,text,boolean),
  horsegpt.shop_order_place_for(uuid,uuid,jsonb,jsonb),
  horsegpt.store_account_of(uuid,uuid),
  horsegpt.store_at_main(uuid),
  horsegpt.store_can(uuid),
  horsegpt.store_charge(uuid,boolean),
  horsegpt.store_exempt(uuid),
  horsegpt.store_item_save(uuid,jsonb),
  horsegpt.store_must(uuid),
  horsegpt.store_my_account(uuid),
  horsegpt.store_order_cancel(uuid),
  horsegpt.store_order_done(uuid),
  horsegpt.store_order_ended(),
  horsegpt.store_owed(uuid),
  horsegpt.store_place_save(uuid,uuid,text,boolean),
  horsegpt.store_place_take(uuid,boolean),
  horsegpt.store_quote(uuid,jsonb,jsonb),
  horsegpt.store_quote_for(uuid,uuid,jsonb,jsonb),
  horsegpt.store_setup_save(uuid,jsonb),
  horsegpt.store_size_lock(uuid,uuid),
  horsegpt.store_stock_count(uuid,uuid,integer),
  horsegpt.store_stock_in(uuid,uuid,integer),
  horsegpt.store_stock_move(uuid,uuid,uuid,integer),
  horsegpt.store_tax(uuid,bigint,bigint,bigint) cascade;

-- Selling with tax, by place, to a house account and with delivery. The shop's own functions keep their names and what they take in; a shop that never
-- set up CounterTop sells exactly as before.
-- Undo: supabase/undo/UNDO_20261227020200_horsegpt_counter_selling.sql

create function horsegpt.store_can(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.flag_on('app_countertop') and horsegpt.shop_is_mine(p_shop);
$$;
create function horsegpt.store_must(p_shop uuid)
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.flag_on('app_countertop') then raise exception 'HG_OFF: CounterTop' using errcode = '22023'; end if;
  if p_shop is null or not horsegpt.shop_is_mine(p_shop) then raise exception 'HG_NOT_YOURS: store' using errcode = '42501'; end if;
end $$;

-- ---------- Setting up ----------
create function horsegpt.store_setup_save(p_shop uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_tax numeric := coalesce(horsegpt.market_num(p ->> 'tax_percent'), 0); v_terms numeric := horsegpt.market_num(p ->> 'terms_days'); v_day numeric := horsegpt.market_num(p ->> 'statement_day');
begin
  perform horsegpt.store_must(p_shop);
  if v_tax not between 0 and 20 then raise exception 'HG_BAD_TAX: a tax rate is 0 to 20 percent' using errcode = '22023'; end if;
  if v_terms not between 0 and 120 or v_terms % 1 <> 0 then raise exception 'HG_BAD_DAYS: 0 to 120 days to pay' using errcode = '22023'; end if;
  if v_day not between 1 and 28 or v_day % 1 <> 0 then raise exception 'HG_BAD_DAYS: a statement day is 1 to 28' using errcode = '22023'; end if;
  insert into horsegpt.store_setup as s (shop_id, tax_percent, terms_days, statement_day, receipt_note)
  values (p_shop, v_tax, v_terms::int, v_day::int, nullif(left(btrim(coalesce(p ->> 'receipt_note', '')), 300), ''))
  on conflict (shop_id) do update set tax_percent = excluded.tax_percent, terms_days = excluded.terms_days, statement_day = excluded.statement_day, receipt_note = excluded.receipt_note returning s.id into v_id;
  perform horsegpt.audit_write('store.setup', 'shop', p_shop::text, null, jsonb_build_object('tax_percent', v_tax, 'terms_days', v_terms, 'statement_day', v_day), null);
  return v_id;
end $$;

create function horsegpt.store_item_save(p_product uuid, p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_shop uuid; v_cost numeric := horsegpt.market_num(p ->> 'cost_cents'); v_low numeric := horsegpt.market_num(p ->> 'low_at');
begin
  select x.shop_id into v_shop from horsegpt.shop_products x where x.id = p_product;
  perform horsegpt.store_must(v_shop);
  if v_cost not between 0 and 100000000 or v_low not between 0 and 1000000 or v_low % 1 <> 0 then raise exception 'HG_BAD_NUMBER: check the cost and the low mark' using errcode = '22023'; end if;
  insert into horsegpt.store_items as i (product_id, taxable, vendor, cost_cents, low_at) values (p_product, coalesce((p ->> 'taxable')::boolean, true), nullif(left(btrim(coalesce(p ->> 'vendor', '')), 120), ''), v_cost::int, v_low::int)
  on conflict (product_id) do update set taxable = excluded.taxable, vendor = excluded.vendor, cost_cents = excluded.cost_cents, low_at = excluded.low_at;
end $$;

-- ---------- Stock by place ----------
create function horsegpt.store_place_save(p_shop uuid, p_place uuid, p_name text, p_gone boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_place; v_max integer := horsegpt.setting_int('store_places_max', 20);
begin
  perform horsegpt.store_must(p_shop);
  if char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then raise exception 'HG_BAD_NAME: name the place' using errcode = '22023'; end if;
  if v_id is null then
    if (select count(*) from horsegpt.store_places x where x.shop_id = p_shop and not x.gone) >= v_max then raise exception 'HG_RATE_LIMIT: % places in a store', v_max using errcode = '54000'; end if;
    insert into horsegpt.store_places (shop_id, name) values (p_shop, btrim(p_name)) returning id into v_id;
  else
    update horsegpt.store_places set name = btrim(p_name), gone = coalesce(p_gone, false) where id = v_id and shop_id = p_shop;
    if not found then raise exception 'HG_NOT_FOUND: place' using errcode = '22023'; end if;
    -- what was at a closed place counts as being at the main store
    if p_gone then delete from horsegpt.store_place_stock where place_id = v_id; end if;
  end if;
  return v_id;
end $$;

-- Locks a size for a change and says how many are counted in all.
create function horsegpt.store_size_lock(p_variant uuid, p_place uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_shop uuid; v_stock integer;
begin
  select x.shop_id into v_shop from horsegpt.shop_variants v join horsegpt.shop_products x on x.id = v.product_id where v.id = p_variant;
  perform horsegpt.store_must(v_shop);
  if p_place is not null and not exists (select 1 from horsegpt.store_places s where s.id = p_place and s.shop_id = v_shop and not s.gone) then raise exception 'HG_NOT_FOUND: place' using errcode = '22023'; end if;
  select v.stock into v_stock from horsegpt.shop_variants v where v.id = p_variant for update;
  return v_stock;
end $$;

-- What is at the main store: the count, less what sits at the other places. Under zero means a sale came out of a place nobody noted, so it needs a new count.
create function horsegpt.store_at_main(p_variant uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select v.stock - coalesce((select sum(s.qty) from horsegpt.store_place_stock s where s.variant_id = v.id), 0)::int from horsegpt.shop_variants v where v.id = p_variant;
$$;

-- A new count of one place. The shop's total moves by the difference.
create function horsegpt.store_stock_count(p_variant uuid, p_place uuid, p_qty integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_was integer; v_total integer := horsegpt.store_size_lock(p_variant, p_place); v_away integer;
begin
  if p_qty is null or p_qty not between 0 and 1000000 then raise exception 'HG_BAD_NUMBER: how many are there?' using errcode = '22023'; end if;
  select coalesce(sum(s.qty), 0)::int into v_away from horsegpt.store_place_stock s where s.variant_id = p_variant and s.place_id is distinct from p_place;
  if p_place is null then v_total := v_away + p_qty;
  else
    select coalesce((select s.qty from horsegpt.store_place_stock s where s.variant_id = p_variant and s.place_id = p_place), 0) into v_was;
    v_total := greatest(coalesce(v_total, v_was) - v_was, 0) + p_qty;
    insert into horsegpt.store_place_stock as s (place_id, variant_id, qty) values (p_place, p_variant, p_qty) on conflict (place_id, variant_id) do update set qty = excluded.qty;
  end if;
  if v_total > 1000000 then raise exception 'HG_BAD_NUMBER: that is more than a store can count' using errcode = '22023'; end if;
  update horsegpt.shop_variants set stock = v_total, low_told_at = null where id = p_variant;
  return v_total;
end $$;

-- A delivery came in: added to a place and to the total.
create function horsegpt.store_stock_in(p_variant uuid, p_place uuid, p_qty integer)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_total integer := coalesce(horsegpt.store_size_lock(p_variant, p_place), 0);
begin
  if p_qty is null or p_qty < 1 or v_total + p_qty::bigint > 1000000 then raise exception 'HG_BAD_NUMBER: how many came in?' using errcode = '22023'; end if;
  update horsegpt.shop_variants set stock = v_total + p_qty, low_told_at = null where id = p_variant;
  if p_place is not null then insert into horsegpt.store_place_stock as s (place_id, variant_id, qty) values (p_place, p_variant, p_qty) on conflict (place_id, variant_id) do update set qty = s.qty + excluded.qty; end if;
  return v_total + p_qty;
end $$;

-- Moves stock between places. Empty means the main store. The total stays the same.
create function horsegpt.store_stock_move(p_variant uuid, p_from uuid, p_to uuid, p_qty integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_total integer := horsegpt.store_size_lock(p_variant, p_from); v_there integer;
begin
  perform horsegpt.store_size_lock(p_variant, p_to);
  if v_total is null then raise exception 'HG_NOT_COUNTED: count it first' using errcode = '22023'; end if;
  if p_from is not distinct from p_to then raise exception 'HG_PICK_ONE: pick two different places' using errcode = '22023'; end if;
  v_there := case when p_from is null then horsegpt.store_at_main(p_variant) else coalesce((select s.qty from horsegpt.store_place_stock s where s.variant_id = p_variant and s.place_id = p_from), 0) end;
  if p_qty is null or p_qty < 1 or p_qty > v_there then raise exception 'HG_SOLD_OUT: only % there', greatest(v_there, 0) using errcode = '22023'; end if;
  if p_from is not null then update horsegpt.store_place_stock set qty = qty - p_qty where variant_id = p_variant and place_id = p_from; end if;
  if p_to is not null then insert into horsegpt.store_place_stock as s (place_id, variant_id, qty) values (p_to, p_variant, p_qty) on conflict (place_id, variant_id) do update set qty = s.qty + excluded.qty; end if;
end $$;

-- After stock comes off the total, it also comes off the place it was sold from, and goes back there when the sale is undone.
create function horsegpt.store_place_take(p_order uuid, p_back boolean)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.store_place_stock s set qty = case when p_back then s.qty + x.qty else greatest(s.qty - x.qty, 0) end
    from (select o.place_id, l.variant_id, sum(coalesce(l.taken, 0))::int qty from horsegpt.shop_order_lines l join horsegpt.shop_orders o on o.id = l.order_id where o.id = p_order and o.place_id is not null and l.variant_id is not null group by 1, 2) x
   where s.place_id = x.place_id and s.variant_id = x.variant_id;
$$;

-- The shop's own stock step, with one change: a product can carry its own low mark.
create or replace function horsegpt.shop_take_stock(p_order uuid, p_strict boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_owner uuid; v_stock integer; v_low integer := horsegpt.setting_int('shop_low_stock', 3);
begin
  select s.owner_id into v_owner from horsegpt.shops s join horsegpt.shop_orders o on o.shop_id = s.id where o.id = p_order;
  for r in select l.id, l.variant_id, l.qty, l.title, i.low_at from horsegpt.shop_order_lines l left join horsegpt.store_items i on i.product_id = l.product_id where l.order_id = p_order and l.variant_id is not null order by l.variant_id, l.id loop
    select v.stock into v_stock from horsegpt.shop_variants v where v.id = r.variant_id for update;
    if v_stock is null then continue; end if;
    if p_strict and v_stock < r.qty then raise exception 'HG_SOLD_OUT: %', r.title using errcode = '22023'; end if;
    -- a booth sale can go past the count; only what was really there comes off, and only that goes back
    update horsegpt.shop_order_lines set taken = least(v_stock, r.qty) where id = r.id;
    update horsegpt.shop_variants v set stock = v_stock - least(v_stock, r.qty) where v.id = r.variant_id;
    update horsegpt.shop_variants v set low_told_at = now() where v.id = r.variant_id and v.stock <= coalesce(r.low_at, v_low) and v.low_told_at is null;
    if found then perform horsegpt.notify(v_owner, 'messages', 'shop_low', 'Running low', r.title, '/shop/manage', null, 'shop_order', p_order); end if;
  end loop;
end $$;

-- ---------- Tax and the price of a basket ----------
-- Tax on the taxed part of a basket, after any discount, at the store's own rate. Whole cents.
create function horsegpt.store_tax(p_shop uuid, p_items bigint, p_taxed bigint, p_off bigint)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select round(p_taxed * (1 - case when p_items > 0 then p_off::numeric / p_items else 0 end) * s.tax_percent / 100)::int from horsegpt.store_setup s where s.shop_id = p_shop), 0);
$$;

create function horsegpt.store_exempt(p_account uuid)
returns text language sql stable security definer set search_path = '' as $$
  select a.exempt_reason from horsegpt.store_accounts a where a.id = p_account and (a.exempt_until is null or a.exempt_until >= current_date);
$$;

-- The sum of a basket, with no question of who may look: only the functions below call it, each after its own check.
create function horsegpt.shop_basket_sum(p_shop uuid, p_lines jsonb, p_code text, p_ship boolean)
returns table (items_cents integer, off_cents integer, ship_cents integer, total_cents integer, code_id uuid) language plpgsql stable security definer set search_path = '' as $$
declare v_items bigint; v_off bigint := 0; v_ship integer := 0; c horsegpt.shop_codes%rowtype; s horsegpt.shops%rowtype; v_n integer;
begin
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
end 
$$;
create or replace function horsegpt.shop_basket(p_shop uuid, p_lines jsonb, p_code text, p_ship boolean)
returns table (items_cents integer, off_cents integer, ship_cents integer, total_cents integer, code_id uuid) language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.can_see_shop(p_shop) then raise exception 'HG_NOT_FOUND: shop' using errcode = '22023'; end if;
  return query select * from horsegpt.shop_basket_sum(p_shop, p_lines, p_code, p_ship);
end $$;

-- Someone's own open house account at a store.
create function horsegpt.store_account_of(p_who uuid, p_shop uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select a.id from horsegpt.store_accounts a where a.shop_id = p_shop and a.member_id = p_who and a.closed_at is null and horsegpt.flag_on('app_countertop') and horsegpt.flag_on('store_house_accounts');
$$;
create function horsegpt.store_my_account(p_shop uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select horsegpt.store_account_of((select auth.uid()), p_shop);
$$;

-- The whole price of a basket: the shop's own sum, then the delivery fee in place of shipping, then tax.
create function horsegpt.store_quote_for(p_who uuid, p_shop uuid, p_lines jsonb, p jsonb)
returns table (items_cents integer, off_cents integer, ship_cents integer, tax_cents integer, total_cents integer, code_id uuid, exempt_reason text) language plpgsql stable security definer set search_path = '' as $$
declare b record; z horsegpt.store_zones%rowtype; v_taxed bigint; v_tax integer; v_ship integer; v_exempt text := horsegpt.store_exempt(horsegpt.store_account_of(p_who, p_shop)); v_zone uuid := nullif(p ->> 'zone', '')::uuid;
begin
  select * into b from horsegpt.shop_basket_sum(p_shop, p_lines, p ->> 'code', v_zone is null and coalesce((p ->> 'ship')::boolean, false));
  v_ship := b.ship_cents;
  if v_zone is not null then
    if not (horsegpt.flag_on('app_countertop') and horsegpt.flag_on('store_deliveries')) then raise exception 'HG_OFF: delivery' using errcode = '22023'; end if;
    select * into z from horsegpt.store_zones x where x.id = v_zone and x.shop_id = p_shop and not x.gone;
    if z.id is null then raise exception 'HG_NO_ZONE: the store does not deliver there' using errcode = '22023'; end if;
    if b.items_cents - b.off_cents < z.min_cents then raise exception 'HG_ZONE_MIN: $% is the smallest order it delivers there', to_char(z.min_cents / 100.0, 'FM999,999,990.00') using errcode = '22023'; end if;
    v_ship := z.fee_cents;
  end if;
  select coalesce(sum(v.price_cents::bigint * horsegpt.market_num(e ->> 'qty')::int), 0) into v_taxed from jsonb_array_elements(p_lines) e join horsegpt.shop_variants v on v.id = (e ->> 'variant')::uuid left join horsegpt.store_items i on i.product_id = v.product_id where coalesce(i.taxable, true);
  v_tax := case when v_exempt is null then horsegpt.store_tax(p_shop, b.items_cents, v_taxed, b.off_cents) else 0 end;
  return query select b.items_cents, b.off_cents, v_ship, v_tax, b.items_cents - b.off_cents + v_ship + v_tax, b.code_id, v_exempt;
end $$;
create function horsegpt.store_quote(p_shop uuid, p_lines jsonb, p jsonb)
returns table (items_cents integer, off_cents integer, ship_cents integer, tax_cents integer, total_cents integer, code_id uuid, exempt_reason text) language plpgsql stable security definer set search_path = '' as $$
begin
  if not horsegpt.can_see_shop(p_shop) then raise exception 'HG_NOT_FOUND: shop' using errcode = '22023'; end if;
  return query select * from horsegpt.store_quote_for((select auth.uid()), p_shop, p_lines, p);
end $$;

-- The shop's own order step. New: tax, delivery to an area on a day, and charging it to the buyer's house account.
-- One order for one buyer. Who may ask is checked by the caller: the member themselves below, or the store's timer.
create function horsegpt.shop_order_place_for(p_who uuid, p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := p_who; s horsegpt.shops%rowtype; b record; v_id uuid; v_zone uuid := nullif(p ->> 'zone', '')::uuid; v_ship boolean := v_zone is not null or coalesce((p ->> 'ship')::boolean, false); v_day date := nullif(p ->> 'on_day', '')::date;
  v_max integer := horsegpt.setting_int('shop_orders_per_day', 30); v_minor boolean := horsegpt.is_minor_account(v_me); v_card boolean := coalesce((p ->> 'card')::boolean, false); v_acct uuid; v_no integer;
begin
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if v_card and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if v_minor and not horsegpt.flag_on('market_minors') then raise exception 'HG_ADULTS_ONLY: a parent can do this from their own account' using errcode = '42501'; end if;
  if horsegpt.flag_on('app_countertop') and not horsegpt.flag_on('store_member_orders') and exists (select 1 from horsegpt.store_setup x where x.shop_id = p_shop) then raise exception 'HG_OFF: orders from stores' using errcode = '22023'; end if;
  if coalesce((p ->> 'account')::boolean, false) then
    v_acct := horsegpt.store_account_of(v_me, p_shop);
    if v_acct is null or v_minor then raise exception 'HG_NO_ACCOUNT: you have no open house account here' using errcode = '42501'; end if;
    v_card := false;
  end if;
  select * into b from horsegpt.store_quote_for(v_me, p_shop, p_lines, p);
  select * into s from horsegpt.shops where id = p_shop for update;
  if not s.open then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if not v_ship and not s.pickup then raise exception 'HG_NO_PICKUP: this shop only ships' using errcode = '22023'; end if;
  if v_ship and char_length(btrim(coalesce(p ->> 'ship_to', ''))) < 10 then raise exception 'HG_NO_ADDRESS: write the address to send it to' using errcode = '22023'; end if;
  if v_day is not null and (v_zone is null or v_day not between current_date and current_date + 60 or not exists (select 1 from horsegpt.store_zones z where z.id = v_zone and (cardinality(z.days) = 0 or extract(dow from v_day)::int = any (z.days)))) then
    raise exception 'HG_BAD_DAY: the store does not deliver there that day' using errcode = '22023'; end if;
  if horsegpt.market_num(p ->> 'seen_cents') <> b.total_cents then raise exception 'HG_PRICE_MOVED: the price changed since you opened this' using errcode = '22023'; end if;
  if btrim(coalesce(p ->> 'note', '')) <> '' and horsegpt.market_quiet_me(v_me, s.owner_id) then raise exception 'HG_PARENT_WRITES: your parent writes this' using errcode = '42501'; end if;
  if b.total_cents < 1 then v_card := false; end if;
  if (select count(*) from horsegpt.shop_orders o where o.buyer_id = v_me and o.created_at > now() - interval '1 day') >= v_max then raise exception 'HG_RATE_LIMIT: % orders a day', v_max using errcode = '54000'; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_id, kind, status, pay_how, pickup, ship_to, note, items_cents, off_cents, ship_cents, total_cents, code_id, tax_cents, exempt_reason, account_id, zone_id, deliver_on)
  values (p_shop, v_no, v_me, 'online', case when v_minor then 'waiting_parent' else 'new' end, case when v_card then 'card' when v_acct is not null then 'other' else 'direct' end, not v_ship, case when v_ship then left(btrim(p ->> 'ship_to'), 500) end, nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''), b.items_cents, b.off_cents, b.ship_cents, b.total_cents, b.code_id, b.tax_cents, b.exempt_reason, v_acct, v_zone, v_day) returning id into v_id;
  perform horsegpt.shop_add_lines(v_id, p_lines);
  if v_minor then
    if horsegpt.market_tell_parents(v_me, 'Your child wants to order from ' || s.name || '. Say yes or no', '/market/parent', v_id) = 0 then raise exception 'HG_NEEDS_PARENT: link a parent to your account first' using errcode = '42501'; end if;
  else perform horsegpt.shop_order_start(v_id); end if;
  return v_id;
end $$;
create or replace function horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if not horsegpt.can_see_shop(p_shop) then raise exception 'HG_NOT_FOUND: shop' using errcode = '22023'; end if;
  if horsegpt.shop_is_mine(p_shop) then raise exception 'HG_OWN_LISTING: this is your own shop' using errcode = '22023'; end if;
  return horsegpt.shop_order_place_for((select auth.uid()), p_shop, p_lines, p);
end $$;

-- ---------- Charging a house account ----------
-- What an account owes: charges not on a statement yet, plus what is still owed on its statements, less money and credit not used up.
create function horsegpt.store_owed(p_account uuid)
returns bigint language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(e.cents) from horsegpt.store_entries e left join horsegpt.client_invoices i on i.id = e.invoice_id where e.account_id = p_account and e.kind = 'charge' and not e.voided and (i.id is null or i.status = 'void')), 0)::bigint
       + coalesce((select sum(horsegpt.invoice_balance(i.id)) from horsegpt.client_invoices i where i.status in ('draft', 'sent', 'overdue') and i.id in (select e.invoice_id from horsegpt.store_entries e where e.account_id = p_account)), 0)::bigint
       - coalesce((select sum(e.cents - e.used_cents) from horsegpt.store_entries e left join horsegpt.client_invoices i on i.id = e.invoice_id where e.account_id = p_account and e.kind <> 'charge' and not e.voided and (i.id is null or i.status = 'void')), 0)::bigint;
$$;

-- Puts an order on its account. An order from a member stops at the account's limit; a sale already made at the counter is kept and marked.
create function horsegpt.store_charge(p_order uuid, p_strict boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype; a horsegpt.store_accounts%rowtype; v_cents bigint; v_over boolean;
begin
  select * into o from horsegpt.shop_orders where id = p_order;
  select * into a from horsegpt.store_accounts where id = o.account_id for update;
  v_cents := o.total_cents - o.deposit_cents;
  if a.id is null or v_cents < 1 then return; end if;
  v_over := a.closed_at is not null or (a.limit_cents is not null and horsegpt.store_owed(a.id) + v_cents > a.limit_cents);
  if v_over and p_strict then raise exception 'HG_OVER_LIMIT: this goes past the limit on your house account' using errcode = '22023'; end if;
  insert into horsegpt.store_entries (account_id, kind, cents, order_id, what, on_day, over_limit, created_by) values (a.id, 'charge', v_cents, o.id, 'Order ' || o.number, o.sold_at::date, v_over, (select auth.uid()));
end $$;

-- Takes the stock, uses up the code, then either charges the house account or opens the deal the two sides finish it in, and tells the shop.
create or replace function horsegpt.shop_order_start(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype; s horsegpt.shops%rowtype; v_deal uuid := gen_random_uuid();
begin
  select * into o from horsegpt.shop_orders where id = p_order;
  select * into s from horsegpt.shops where id = o.shop_id;
  perform horsegpt.shop_take_stock(p_order, true);
  if o.code_id is not null then
    update horsegpt.shop_codes set uses = uses + 1 where id = o.code_id and (uses_max is null or uses < uses_max);
    if not found then raise exception 'HG_BAD_CODE: that code does not work' using errcode = '22023'; end if;
  end if;
  if o.account_id is not null then v_deal := null; perform horsegpt.store_charge(p_order, true);
  elsif o.total_cents > 0 then
    insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, kind, terms) values (v_deal, s.owner_id, o.buyer_id, o.total_cents, 'open', 'deal-' || v_deal, 'shop', s.name || ', order ' || o.number);
  else v_deal := null; end if;
  update horsegpt.shop_orders set status = 'new', placed_at = now(), deal_id = v_deal, paid = v_deal is null and (o.account_id is null or o.total_cents = 0) where id = p_order;
  perform horsegpt.notify(s.owner_id, 'messages', 'shop_order', 'New order ' || o.number || ': $' || to_char(o.total_cents / 100.0, 'FM999,999,990.00'), s.name, case when exists (select 1 from horsegpt.store_setup x where x.shop_id = s.id) and horsegpt.flag_on('app_countertop') then '/counter/orders' else '/shop/manage' end, o.buyer_id, 'shop_order', p_order);
end $$;

-- The register's own sale. New: the tax the till showed, the place it was sold from, a house account, a tax-free buyer and a deposit already paid.
-- The money or the goods already changed hands, so the sale is kept as the till had it; a charge past the account's limit is kept and marked.
create or replace function horsegpt.shop_booth_sale(p_shop uuid, p_key text, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_no integer; v_at timestamptz := least(coalesce(nullif(p ->> 'sold_at', '')::timestamptz, now()), now()); v_how text := coalesce(p ->> 'how', 'cash'); v_total bigint; v_tax numeric := coalesce(horsegpt.market_num(p ->> 'tax_cents'), 0); v_dep numeric := coalesce(horsegpt.market_num(p ->> 'deposit_cents'), 0);
  v_acct uuid := nullif(p ->> 'account', '')::uuid; v_place uuid := nullif(p ->> 'place', '')::uuid;
begin
  if not horsegpt.shop_is_mine(p_shop) then raise exception 'HG_NOT_YOURS: shop' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_booth') then raise exception 'HG_OFF: booth sales' using errcode = '22023'; end if;
  if v_how not in ('cash', 'check', 'other') or p_key !~ '^[A-Za-z0-9-]{8,60}$' then raise exception 'HG_BAD_KIND: how they paid' using errcode = '22023'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 100 then raise exception 'HG_EMPTY: the basket is empty' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_lines) e where coalesce(horsegpt.market_num(e ->> 'qty'), 0) not between 1 and 9999 or horsegpt.market_num(e ->> 'qty') % 1 <> 0) then raise exception 'HG_EMPTY: how many?' using errcode = '22023'; end if;
  if v_acct is not null and not exists (select 1 from horsegpt.store_accounts a where a.id = v_acct and a.shop_id = p_shop) then raise exception 'HG_NO_ACCOUNT: that house account is not at this store' using errcode = '22023'; end if;
  perform 1 from horsegpt.shops where id = p_shop for update;
  select o.id into v_id from horsegpt.shop_orders o where o.shop_id = p_shop and o.offline_key = p_key;
  if v_id is not null then return v_id; end if;
  update horsegpt.shops set next_no = next_no + 1 where id = p_shop returning next_no - 1 into v_no;
  insert into horsegpt.shop_orders (shop_id, number, buyer_name, sold_by, kind, status, paid, pay_how, items_cents, total_cents, offline_key, placed_at, sold_at, note, account_id, place_id, exempt_reason)
  values (p_shop, v_no, coalesce((select a.name from horsegpt.store_accounts a where a.id = v_acct), nullif(left(btrim(coalesce(p ->> 'buyer', '')), 120), '')), (select auth.uid()), 'booth', 'done', v_acct is null, case when v_acct is null then v_how else 'other' end, 0, 0, p_key, now(), greatest(v_at, now() - interval '30 days'), nullif(left(btrim(coalesce(p ->> 'note', '')), 500), ''),
    v_acct, (select x.id from horsegpt.store_places x where x.id = v_place and x.shop_id = p_shop), nullif(left(btrim(coalesce(p ->> 'exempt', '')), 120), '')) returning id into v_id;
  insert into horsegpt.shop_order_lines (order_id, product_id, variant_id, title, qty, price_cents)
  select v_id, x.product_id, x.variant_id, coalesce(nullif(left(btrim(coalesce(e ->> 'title', '')), 200), ''), x.title, 'An item'), horsegpt.market_num(e ->> 'qty')::int,
         case when horsegpt.market_num(e ->> 'price_cents') between 0 and 100000000 then horsegpt.market_num(e ->> 'price_cents')::int else coalesce(x.price_cents, 0) end
    from jsonb_array_elements(p_lines) e
    left join lateral (select y.id product_id, v.id variant_id, v.price_cents, y.title || case when v.label <> '' then ' (' || v.label || ')' else '' end title
                         from horsegpt.shop_variants v join horsegpt.shop_products y on y.id = v.product_id where v.id::text = lower(e ->> 'variant') and y.shop_id = p_shop) x on true;
  select sum(l.price_cents::bigint * l.qty) into v_total from horsegpt.shop_order_lines l where l.order_id = v_id;
  if v_total > 1000000000 then raise exception 'HG_BAD_OFFER: that is too much for one order' using errcode = '22023'; end if;
  -- a rate is never over 20 percent, so a bigger tax is a mistake, not a tax
  v_tax := case when nullif(btrim(coalesce(p ->> 'exempt', '')), '') is not null then 0 else least(greatest(round(v_tax), 0), ceil(v_total * 0.2)) end;
  update horsegpt.shop_orders set items_cents = v_total, tax_cents = v_tax::int, total_cents = v_total + v_tax::int, deposit_cents = least(greatest(round(v_dep), 0), v_total + v_tax)::int where id = v_id;
  perform horsegpt.shop_take_stock(v_id, false);
  perform horsegpt.store_place_take(v_id, false);
  if v_acct is not null then perform horsegpt.store_charge(v_id, false); end if;
  return v_id;
end $$;

-- Whatever ends a sale (an undo at the till, a deal called off, a refund), its account charge ends with it: taken off if no statement went out, given back as credit if one did.
-- Someone who may change the store's books puts the credit on the open statement right away; after anyone else it waits for the store's next payment or statement.
create function horsegpt.store_order_ended()
returns trigger language plpgsql security definer set search_path = '' as $$
declare e record; v_books boolean := horsegpt.barn_can((select s.profile_id from horsegpt.shops s where s.id = new.shop_id), 'money');
begin
  if new.status <> 'cancelled' or old.status = 'cancelled' then return null; end if;
  for e in select x.*, i.id live from horsegpt.store_entries x left join horsegpt.client_invoices i on i.id = x.invoice_id and i.status <> 'void' where x.order_id = new.id and x.kind = 'charge' and not x.voided for update of x loop
    if e.live is null then update horsegpt.store_entries set voided = true where id = e.id;
    else insert into horsegpt.store_entries (account_id, kind, cents, order_id, what, created_by) values (e.account_id, 'credit', e.cents, new.id, 'Order ' || new.number || ' called off', (select auth.uid()));
      if v_books then perform horsegpt.store_apply(e.account_id); end if;
    end if;
  end loop;
  if new.place_id is not null then perform horsegpt.store_place_take(new.id, true); end if;
  delete from horsegpt.store_stops where order_id = new.id and done_at is null;
  update horsegpt.store_specials set status = 'arrived', order_id = null where order_id = new.id and status = 'done';
  return null;
end $$;
create trigger store_order_ended after update of status on horsegpt.shop_orders for each row execute function horsegpt.store_order_ended();

-- An order on a house account has no deal behind it, so the store finishes it here, and either side can call it off before it leaves.
create function horsegpt.store_order_done(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null then raise exception 'HG_NOT_FOUND: order' using errcode = '22023'; end if;
  perform horsegpt.store_must(o.shop_id);
  if o.kind <> 'online' or o.deal_id is not null or o.status not in ('new', 'ready', 'sent') then raise exception 'HG_BAD_STEP: order' using errcode = '22023'; end if;
  update horsegpt.shop_orders set status = 'done' where id = p_order;
end $$;
create function horsegpt.store_order_cancel(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype; v_me uuid := (select auth.uid()); v_store boolean;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  v_store := o.id is not null and horsegpt.shop_is_mine(o.shop_id);
  if o.id is null or not horsegpt.is_member() or not (v_store or o.buyer_id = v_me) then raise exception 'HG_NOT_FOUND: order' using errcode = '22023'; end if;
  if o.kind <> 'online' or o.account_id is null or o.deal_id is not null or not (o.status = 'new' or (v_store and o.status in ('ready', 'sent'))) then raise exception 'HG_BAD_STEP: order' using errcode = '22023'; end if;
  perform horsegpt.shop_put_back(p_order);
  if o.code_id is not null then update horsegpt.shop_codes set uses = greatest(uses - 1, 0) where id = o.code_id; end if;
  update horsegpt.shop_orders set status = 'cancelled' where id = p_order;
  perform horsegpt.notify(case when v_store then o.buyer_id else s.owner_id end, 'messages', 'shop_order', 'Order ' || o.number || ' was called off', s.name, case when v_store then '/my-store' else '/counter/orders' end, v_me, 'shop_order', p_order) from horsegpt.shops s where s.id = o.shop_id;
end $$;

revoke all on function horsegpt.store_can(uuid), horsegpt.store_must(uuid), horsegpt.store_setup_save(uuid, p jsonb), horsegpt.store_item_save(uuid, p jsonb), horsegpt.store_place_save(uuid, uuid, text, boolean), horsegpt.store_size_lock(uuid, uuid), horsegpt.store_at_main(uuid), horsegpt.store_stock_count(uuid, uuid, integer), horsegpt.store_stock_in(uuid, uuid, integer), horsegpt.store_stock_move(uuid, uuid, uuid, integer), horsegpt.store_place_take(uuid, boolean), horsegpt.store_tax(uuid, bigint, bigint, bigint), horsegpt.store_exempt(uuid), horsegpt.shop_basket_sum(uuid, jsonb, text, boolean), horsegpt.store_account_of(uuid, uuid), horsegpt.store_my_account(uuid), horsegpt.store_quote_for(uuid, uuid, jsonb, p jsonb), horsegpt.store_quote(uuid, jsonb, p jsonb), horsegpt.shop_order_place_for(uuid, uuid, jsonb, p jsonb), horsegpt.store_owed(uuid), horsegpt.store_charge(uuid, boolean), horsegpt.store_order_ended(), horsegpt.store_order_done(uuid), horsegpt.store_order_cancel(uuid) from public, anon, authenticated;
grant execute on function horsegpt.store_can(uuid), horsegpt.store_setup_save(uuid, p jsonb), horsegpt.store_item_save(uuid, p jsonb), horsegpt.store_place_save(uuid, uuid, text, boolean), horsegpt.store_stock_count(uuid, uuid, integer), horsegpt.store_stock_in(uuid, uuid, integer), horsegpt.store_stock_move(uuid, uuid, uuid, integer), horsegpt.store_quote(uuid, jsonb, p jsonb), horsegpt.store_order_done(uuid), horsegpt.store_order_cancel(uuid) to authenticated;

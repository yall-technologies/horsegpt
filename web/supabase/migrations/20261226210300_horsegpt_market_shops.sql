-- A shop for a member or a business page: products with sizes and stock, codes, orders, booth sales that work with no signal, and reminders to buy again.
-- Additive. Undo: supabase/undo/UNDO_20261226210300_horsegpt_market_shops.sql

create table if not exists horsegpt.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  about text check (char_length(about) <= 2000),
  logo_path text check (char_length(logo_path) <= 300),
  pickup_note text check (char_length(pickup_note) <= 500),
  how_to_pay text check (char_length(how_to_pay) <= 500),
  returns_note text check (char_length(returns_note) <= 1000),
  pickup boolean not null default true,
  ships boolean not null default false,
  ship_cents integer not null default 0 check (ship_cents between 0 and 10000000),
  free_ship_cents integer check (free_ship_cents > 0),
  open boolean not null default true,
  next_no integer not null default 1,
  created_at timestamptz not null default now()
);
create unique index if not exists shops_owner_idx on horsegpt.shops (owner_id);
create index if not exists shops_profile_idx on horsegpt.shops (profile_id) where profile_id is not null;
comment on table horsegpt.shops is 'A member''s or business page''s shop.';

create table if not exists horsegpt.shop_products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text check (char_length(body) <= 4000),
  category text check (char_length(category) <= 60),
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 10),
  options_name text check (char_length(options_name) <= 40),
  status text not null default 'draft' check (status in ('draft', 'live', 'gone')),
  search tsvector generated always as (to_tsvector('english'::regconfig, title || ' ' || coalesce(category, '') || ' ' || coalesce(body, ''))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shop_products_shop_idx on horsegpt.shop_products (shop_id, status, created_at desc);
create index if not exists shop_products_live_idx on horsegpt.shop_products (created_at desc) where status = 'live';
create index if not exists shop_products_photos_idx on horsegpt.shop_products using gin (photos jsonb_path_ops);
create index if not exists shops_logo_idx on horsegpt.shops (logo_path) where logo_path is not null;
create index if not exists shop_products_search_idx on horsegpt.shop_products using gin (search);
comment on table horsegpt.shop_products is 'What a shop sells.';

create table if not exists horsegpt.shop_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references horsegpt.shop_products (id) on delete cascade,
  label text not null default '' check (char_length(label) <= 60),
  price_cents integer not null check (price_cents between 0 and 100000000),
  stock integer check (stock >= 0),
  sku text check (char_length(sku) <= 60),
  place integer not null default 0,
  gone boolean not null default false,
  low_told_at timestamptz
);
create index if not exists shop_variants_idx on horsegpt.shop_variants (product_id, place);
comment on table horsegpt.shop_variants is 'The sizes or kinds of a product, each with its price and how many are left. No stock number means it is not counted.';

create table if not exists horsegpt.shop_codes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9]{3,20}$'),
  percent_off integer check (percent_off between 1 and 100),
  cents_off integer check (cents_off > 0),
  ends_at timestamptz,
  uses_max integer check (uses_max > 0),
  uses integer not null default 0,
  off boolean not null default false,
  created_at timestamptz not null default now(),
  check ((percent_off is null) <> (cents_off is null)),
  unique (shop_id, code)
);
comment on table horsegpt.shop_codes is 'A shop''s discount codes. Only the shop reads them.';

create table if not exists horsegpt.shop_orders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  number integer not null,
  buyer_id uuid references auth.users (id) on delete set null,
  buyer_name text check (char_length(buyer_name) <= 120),
  sold_by uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('online', 'booth')),
  status text not null check (status in ('waiting_parent', 'new', 'ready', 'sent', 'done', 'cancelled')),
  paid boolean not null default false,
  pay_how text not null check (pay_how in ('direct', 'card', 'cash', 'check', 'other')),
  pickup boolean not null default true,
  ship_to text check (char_length(ship_to) <= 500),
  carrier text check (char_length(carrier) <= 60),
  tracking text check (char_length(tracking) <= 80),
  note text check (char_length(note) <= 500),
  items_cents integer not null check (items_cents >= 0),
  off_cents integer not null default 0 check (off_cents >= 0),
  ship_cents integer not null default 0 check (ship_cents >= 0),
  total_cents integer not null check (total_cents >= 0),
  code_id uuid references horsegpt.shop_codes (id) on delete set null,
  deal_id uuid unique references horsegpt.tradingpost_orders (id) on delete set null,
  offline_key text check (offline_key ~ '^[A-Za-z0-9-]{8,60}$'),
  placed_at timestamptz,
  sold_at timestamptz not null default now(),
  created_at timestamptz not null default clock_timestamp(),
  unique (shop_id, number),
  unique (shop_id, offline_key)
);
create index if not exists shop_orders_shop_idx on horsegpt.shop_orders (shop_id, created_at desc);
create index if not exists shop_orders_buyer_idx on horsegpt.shop_orders (buyer_id, created_at desc) where buyer_id is not null;
create index if not exists shop_orders_sold_by_idx on horsegpt.shop_orders (sold_by) where sold_by is not null;
create index if not exists shop_orders_code_idx on horsegpt.shop_orders (code_id) where code_id is not null;
comment on table horsegpt.shop_orders is 'Orders placed in a shop and sales made at its booth.';

create table if not exists horsegpt.shop_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references horsegpt.shop_orders (id) on delete cascade,
  product_id uuid references horsegpt.shop_products (id) on delete set null,
  variant_id uuid references horsegpt.shop_variants (id) on delete set null,
  title text not null check (char_length(title) <= 200),
  qty integer not null check (qty between 1 and 9999),
  taken integer check (taken >= 0),
  price_cents integer not null check (price_cents >= 0)
);
create index if not exists shop_order_lines_idx on horsegpt.shop_order_lines (order_id);
create index if not exists shop_order_lines_product_idx on horsegpt.shop_order_lines (product_id) where product_id is not null;
create index if not exists shop_order_lines_variant_idx on horsegpt.shop_order_lines (variant_id) where variant_id is not null;
comment on table horsegpt.shop_order_lines is 'What was on an order, at the price that day.';

create table if not exists horsegpt.shop_reorders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references horsegpt.shop_products (id) on delete cascade,
  every_days integer not null check (every_days between 1 and 730),
  next_on date not null,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);
create index if not exists shop_reorders_due_idx on horsegpt.shop_reorders (next_on);
create index if not exists shop_reorders_product_idx on horsegpt.shop_reorders (product_id);
comment on table horsegpt.shop_reorders is 'A member''s reminder to buy a product again.';

alter table horsegpt.shops enable row level security;
alter table horsegpt.shops force row level security;
alter table horsegpt.shop_products enable row level security;
alter table horsegpt.shop_products force row level security;
alter table horsegpt.shop_variants enable row level security;
alter table horsegpt.shop_variants force row level security;
alter table horsegpt.shop_codes enable row level security;
alter table horsegpt.shop_codes force row level security;
alter table horsegpt.shop_orders enable row level security;
alter table horsegpt.shop_orders force row level security;
alter table horsegpt.shop_order_lines enable row level security;
alter table horsegpt.shop_order_lines force row level security;
alter table horsegpt.shop_reorders enable row level security;
alter table horsegpt.shop_reorders force row level security;

create or replace function horsegpt.shop_is_mine(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.shops s where s.id = p_shop and horsegpt.is_member() and (s.owner_id = (select auth.uid()) or (s.profile_id is not null and horsegpt.is_team_admin(s.profile_id))));
$$;
create or replace function horsegpt.can_see_shop(p_shop uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.shop_is_mine(p_shop) or horsegpt.is_admin() or exists (select 1 from horsegpt.shops s where s.id = p_shop and s.open and horsegpt.is_member() and horsegpt.flag_on('market_shops') and horsegpt.account_active(s.owner_id) and horsegpt.test_row_visible(s.owner_id) and not horsegpt.blocked_either(s.owner_id));
$$;
create or replace function horsegpt.can_see_shop_order(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.shop_orders o where o.id = p_order and horsegpt.is_member() and (o.buyer_id = (select auth.uid()) or horsegpt.is_my_child(o.buyer_id) or (o.placed_at is not null and horsegpt.shop_is_mine(o.shop_id))));
$$;
create policy shops_read on horsegpt.shops for select to authenticated using (horsegpt.can_see_shop(id));
create policy shop_products_read on horsegpt.shop_products for select to authenticated using (horsegpt.shop_is_mine(shop_id) or (status = 'live' and horsegpt.can_see_shop(shop_id)));
create policy shop_variants_read on horsegpt.shop_variants for select to authenticated using (exists (select 1 from horsegpt.shop_products p where p.id = product_id));
create policy shop_codes_read on horsegpt.shop_codes for select to authenticated using (horsegpt.shop_is_mine(shop_id));
create policy shop_orders_read on horsegpt.shop_orders for select to authenticated using (horsegpt.can_see_shop_order(id));
create policy shop_order_lines_read on horsegpt.shop_order_lines for select to authenticated using (horsegpt.can_see_shop_order(order_id));
create policy shop_reorders_read on horsegpt.shop_reorders for select to authenticated using (user_id = (select auth.uid()));

revoke all on horsegpt.shops, horsegpt.shop_products, horsegpt.shop_variants, horsegpt.shop_codes, horsegpt.shop_orders, horsegpt.shop_order_lines, horsegpt.shop_reorders from public, anon, authenticated;
grant select on horsegpt.shops, horsegpt.shop_products, horsegpt.shop_variants, horsegpt.shop_codes, horsegpt.shop_orders, horsegpt.shop_order_lines, horsegpt.shop_reorders to authenticated;
grant select, insert, update, delete on horsegpt.shops, horsegpt.shop_products, horsegpt.shop_variants, horsegpt.shop_codes, horsegpt.shop_orders, horsegpt.shop_order_lines, horsegpt.shop_reorders to service_role;

-- ---------- Setting up a shop ----------
create or replace function horsegpt.shop_save(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_profile uuid := nullif(p ->> 'profile_id', '')::uuid; v_logo text := nullif(btrim(coalesce(p ->> 'logo_path', '')), '');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  if horsegpt.is_minor_account(v_me) then raise exception 'HG_ADULTS_ONLY: a parent opens the shop' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p ->> 'name', ''))) not between 2 and 80 then raise exception 'HG_BAD_NAME: give the shop a name' using errcode = '22023'; end if;
  if v_profile is not null and not horsegpt.is_team_admin(v_profile) then raise exception 'HG_NOT_YOURS: page' using errcode = '42501'; end if;
  if v_logo is not null and v_logo not like v_me::text || '/%' then raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023'; end if;
  select s.id into v_id from horsegpt.shops s where case when p ? 'id' then s.id = (p ->> 'id')::uuid and horsegpt.shop_is_mine(s.id) else s.owner_id = v_me end;
  if v_id is null and p ? 'id' then raise exception 'HG_NOT_YOURS: shop' using errcode = '42501'; end if;
  if v_id is null then insert into horsegpt.shops (owner_id, name) values (v_me, btrim(p ->> 'name')) returning id into v_id; end if;
  update horsegpt.shops s set name = btrim(p ->> 'name'), profile_id = v_profile, about = nullif(left(btrim(coalesce(p ->> 'about', '')), 2000), ''), logo_path = coalesce(v_logo, s.logo_path), pickup_note = nullif(left(btrim(coalesce(p ->> 'pickup_note', '')), 500), ''),
    how_to_pay = nullif(left(btrim(coalesce(p ->> 'how_to_pay', '')), 500), ''), returns_note = nullif(left(btrim(coalesce(p ->> 'returns_note', '')), 1000), ''), pickup = coalesce((p ->> 'pickup')::boolean, false), ships = coalesce((p ->> 'ships')::boolean, false),
    ship_cents = least(greatest(coalesce(horsegpt.market_num(p ->> 'ship_cents'), 0), 0), 10000000)::int, free_ship_cents = nullif(least(greatest(coalesce(horsegpt.market_num(p ->> 'free_ship_cents'), 0), 0), 100000000), 0)::int, open = coalesce((p ->> 'open')::boolean, true) where s.id = v_id;
  if not exists (select 1 from horsegpt.shops s where s.id = v_id and (s.pickup or s.ships)) then raise exception 'HG_PICK_ONE: say how people get their order' using errcode = '22023'; end if;
  return v_id;
end $$;

-- One product with its sizes. A size left out of the list is retired, so old orders keep their link.
create or replace function horsegpt.shop_product_save(p_shop uuid, p_product uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := p_product; v_status text := coalesce(p ->> 'status', 'draft'); v_max integer := horsegpt.setting_int('shop_products_max', 500); v jsonb; v_n integer := 0; v_keep uuid[] := '{}'; v_var uuid; v_photos jsonb := coalesce(p -> 'photos', '[]'::jsonb); v_owner uuid;
begin
  if not horsegpt.shop_is_mine(p_shop) then raise exception 'HG_NOT_YOURS: shop' using errcode = '42501'; end if;
  if not horsegpt.flag_on('market_shops') then raise exception 'HG_OFF: shops' using errcode = '22023'; end if;
  select s.owner_id into v_owner from horsegpt.shops s where s.id = p_shop for update;
  if char_length(btrim(coalesce(p ->> 'title', ''))) not between 2 and 120 or v_status not in ('draft', 'live', 'gone') then raise exception 'HG_BAD_NAME: give it a name' using errcode = '22023'; end if;
  -- A new photo comes from the saver's own folder or the shop owner's. One already on this product stays, whoever added it.
  if jsonb_typeof(v_photos) <> 'array' or exists (select 1 from jsonb_array_elements(v_photos) e where jsonb_typeof(e) <> 'object' or char_length(e ->> 'path') > 300
       or (coalesce(e ->> 'path', '') not like (select auth.uid())::text || '/%' and coalesce(e ->> 'path', '') not like v_owner::text || '/%'
           and not exists (select 1 from horsegpt.shop_products x, jsonb_array_elements(x.photos) o where x.id = p_product and x.shop_id = p_shop and o ->> 'path' = e ->> 'path'))) then
    raise exception 'HG_LISTING_PHOTO: upload photos to your own folder first' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'variants') is distinct from 'array' or jsonb_array_length(p -> 'variants') not between 1 and 50 then raise exception 'HG_NO_PRICE: add a price' using errcode = '22023'; end if;
  if v_id is null then
    if (select count(*) from horsegpt.shop_products x where x.shop_id = p_shop and x.status <> 'gone') >= v_max then raise exception 'HG_RATE_LIMIT: % products in a shop', v_max using errcode = '54000'; end if;
    insert into horsegpt.shop_products (shop_id, title) values (p_shop, btrim(p ->> 'title')) returning id into v_id;
  elsif not exists (select 1 from horsegpt.shop_products x where x.id = v_id and x.shop_id = p_shop) then raise exception 'HG_NOT_FOUND: product' using errcode = '22023'; end if;
  update horsegpt.shop_products set title = btrim(p ->> 'title'), body = nullif(left(btrim(coalesce(p ->> 'body', '')), 4000), ''), category = nullif(left(btrim(coalesce(p ->> 'category', '')), 60), ''), photos = v_photos, options_name = nullif(left(btrim(coalesce(p ->> 'options_name', '')), 40), ''), status = v_status, updated_at = now() where id = v_id;
  for v in select value from jsonb_array_elements(p -> 'variants') loop
    if horsegpt.market_num(v ->> 'price_cents') is null or horsegpt.market_num(v ->> 'price_cents') not between 0 and 100000000 or horsegpt.market_num(v ->> 'stock') not between 0 and 1000000 then raise exception 'HG_NO_PRICE: check the prices and stock' using errcode = '22023'; end if;
    update horsegpt.shop_variants x set label = left(btrim(coalesce(v ->> 'label', '')), 60), price_cents = horsegpt.market_num(v ->> 'price_cents')::int, stock = horsegpt.market_num(v ->> 'stock')::int, sku = nullif(left(btrim(coalesce(v ->> 'sku', '')), 60), ''), place = v_n, gone = false, low_told_at = null
     where x.id = nullif(v ->> 'id', '')::uuid and x.product_id = v_id returning x.id into v_var;
    if v_var is null then
      insert into horsegpt.shop_variants (product_id, label, price_cents, stock, sku, place) values (v_id, left(btrim(coalesce(v ->> 'label', '')), 60), horsegpt.market_num(v ->> 'price_cents')::int, horsegpt.market_num(v ->> 'stock')::int, nullif(left(btrim(coalesce(v ->> 'sku', '')), 60), ''), v_n) returning id into v_var;
    end if;
    v_keep := v_keep || v_var; v_var := null; v_n := v_n + 1;
  end loop;
  update horsegpt.shop_variants set gone = true where product_id = v_id and id <> all (v_keep);
  return v_id;
end $$;

create or replace function horsegpt.shop_stock_set(p_variant uuid, p_stock integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_stock < 0 or p_stock > 1000000 then raise exception 'HG_BAD_KIND: stock' using errcode = '22023'; end if;
  update horsegpt.shop_variants v set stock = p_stock, low_told_at = null from horsegpt.shop_products x where v.id = p_variant and x.id = v.product_id and horsegpt.shop_is_mine(x.shop_id);
  if not found then raise exception 'HG_NOT_YOURS: product' using errcode = '42501'; end if;
end $$;

create or replace function horsegpt.shop_code_save(p_shop uuid, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_code text := upper(btrim(coalesce(p ->> 'code', ''))); v_pct integer := horsegpt.market_num(p ->> 'percent_off')::int; v_cents integer := horsegpt.market_num(p ->> 'cents_off')::int;
begin
  if not horsegpt.shop_is_mine(p_shop) then raise exception 'HG_NOT_YOURS: shop' using errcode = '42501'; end if;
  if v_code !~ '^[A-Z0-9]{3,20}$' then raise exception 'HG_BAD_CODE: 3 to 20 letters and numbers' using errcode = '22023'; end if;
  if (v_pct is null) = (v_cents is null) or v_pct not between 1 and 100 or v_cents < 1 then raise exception 'HG_BAD_OFFER: a percent or an amount off' using errcode = '22023'; end if;
  insert into horsegpt.shop_codes as c (shop_id, code, percent_off, cents_off, ends_at, uses_max, off) values (p_shop, v_code, v_pct, v_cents, nullif(p ->> 'ends_at', '')::timestamptz, nullif(horsegpt.market_num(p ->> 'uses_max'), 0)::int, coalesce((p ->> 'off')::boolean, false))
  on conflict (shop_id, code) do update set percent_off = excluded.percent_off, cents_off = excluded.cents_off, ends_at = excluded.ends_at, uses_max = excluded.uses_max, off = excluded.off returning c.id into v_id;
  return v_id;
end $$;

-- ---------- Ordering ----------
-- Prices a basket from the shop's own numbers. What a phone sends is only which sizes and how many.
create or replace function horsegpt.shop_basket(p_shop uuid, p_lines jsonb, p_code text, p_ship boolean)
returns table (items_cents integer, off_cents integer, ship_cents integer, total_cents integer, code_id uuid) language plpgsql stable security definer set search_path = '' as $$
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
end $$;

create or replace function horsegpt.shop_take_stock(p_order uuid, p_strict boolean)
returns void language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function horsegpt.shop_put_back(p_order uuid)
returns void language sql security definer set search_path = '' as $$
  update horsegpt.shop_variants v set stock = v.stock + x.qty, low_told_at = null from (select l.variant_id, sum(coalesce(l.taken, 0))::int qty from horsegpt.shop_order_lines l where l.order_id = p_order group by 1) x where v.id = x.variant_id and v.stock is not null;
$$;

create or replace function horsegpt.shop_add_lines(p_order uuid, p_lines jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.shop_order_lines (order_id, product_id, variant_id, title, qty, price_cents)
  select p_order, x.id, v.id, x.title || case when v.label <> '' then ' (' || v.label || ')' else '' end, horsegpt.market_num(e ->> 'qty')::int, v.price_cents from jsonb_array_elements(p_lines) e join horsegpt.shop_variants v on v.id = (e ->> 'variant')::uuid join horsegpt.shop_products x on x.id = v.product_id;
$$;

create or replace function horsegpt.shop_order_place(p_shop uuid, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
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
end $$;

-- Takes the stock, uses up the code, opens the deal the two sides finish it in, and tells the shop.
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
  if o.total_cents > 0 then
    insert into horsegpt.tradingpost_orders (id, seller_id, buyer_id, amount_cents, status, idempotency_key, kind, terms) values (v_deal, s.owner_id, o.buyer_id, o.total_cents, 'open', 'deal-' || v_deal, 'shop', s.name || ', order ' || o.number);
  else v_deal := null; end if;
  update horsegpt.shop_orders set status = 'new', placed_at = now(), deal_id = v_deal, paid = v_deal is null where id = p_order;
  perform horsegpt.notify(s.owner_id, 'messages', 'shop_order', 'New order ' || o.number || ': $' || to_char(o.total_cents / 100.0, 'FM999,999,990.00'), s.name, '/shop/manage', o.buyer_id, 'shop_order', p_order);
end $$;

create or replace function horsegpt.shop_order_parent(p_order uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null or horsegpt.guardian_teen_link(o.buyer_id) is null then raise exception 'HG_NOT_PARENT: only a linked parent can answer this' using errcode = '42501'; end if;
  if o.status <> 'waiting_parent' then raise exception 'HG_ANSWERED: this was already answered' using errcode = '22023'; end if;
  if p_yes and not exists (select 1 from horsegpt.shops s where s.id = o.shop_id and s.open and horsegpt.flag_on('market_shops') and horsegpt.account_active(s.owner_id)
       and not exists (select 1 from horsegpt.blocks b where (b.blocker = o.buyer_id and b.blocked = s.owner_id) or (b.blocker = s.owner_id and b.blocked = o.buyer_id))) then raise exception 'HG_CLOSED: the shop is closed' using errcode = '22023'; end if;
  if p_yes and o.pay_how = 'card' and not horsegpt.flag_on('market_card_pay') then raise exception 'HG_OFF: card payments' using errcode = '22023'; end if;
  if p_yes then perform horsegpt.shop_order_start(p_order); else update horsegpt.shop_orders set status = 'cancelled' where id = p_order; end if;
  perform horsegpt.audit_write('market.parent_answer', 'shop_order', p_order::text, null, jsonb_build_object('yes', p_yes), null);
  perform horsegpt.notify(o.buyer_id, 'account', 'market_parent', case when p_yes then 'Your parent said yes. Your order is in' else 'Your parent said no to your order' end, null, '/shop/orders', (select auth.uid()), 'shop_order', p_order);
end $$;

-- The shop moves an order along: ready to pick up, or sent with its tracking number.
create or replace function horsegpt.shop_order_move(p_order uuid, p_to text, p_carrier text, p_tracking text)
returns void language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype; v_name text;
begin
  select * into o from horsegpt.shop_orders where id = p_order for update;
  if o.id is null or o.status = 'waiting_parent' or not horsegpt.shop_is_mine(o.shop_id) then raise exception 'HG_NOT_YOURS: order' using errcode = '42501'; end if;
  if o.kind <> 'online' or o.status in ('done', 'cancelled') or p_to not in ('ready', 'sent') or (p_to = 'ready') <> o.pickup then raise exception 'HG_BAD_STEP: order' using errcode = '22023'; end if;
  update horsegpt.shop_orders set status = p_to, carrier = nullif(left(btrim(coalesce(p_carrier, '')), 60), ''), tracking = nullif(left(btrim(coalesce(p_tracking, '')), 80), '') where id = p_order;
  update horsegpt.tradingpost_orders set handed_at = coalesce(handed_at, now()) where id = o.deal_id and p_to = 'sent';
  select s.name into v_name from horsegpt.shops s where s.id = o.shop_id;
  perform horsegpt.notify(o.buyer_id, 'messages', 'shop_order', case when p_to = 'ready' then 'Your order is ready to pick up' else 'Your order is on its way' end, v_name || ', order ' || o.number || coalesce(': ' || nullif(btrim(p_tracking), ''), ''), '/shop/orders', (select auth.uid()), 'shop_order', p_order);
  if horsegpt.is_minor_account(o.buyer_id) then perform horsegpt.market_tell_parents(o.buyer_id, case when p_to = 'ready' then 'Your child''s order is ready to pick up' else 'Your child''s order is on its way' end, '/market/deals/' || o.deal_id, p_order, nullif(concat_ws(', ', v_name, nullif(btrim(p_carrier), ''), nullif(btrim(p_tracking), '')), '')); end if;
end $$;

-- The deal behind an order decides its end: paid, finished, called off or refunded.
create or replace function horsegpt.shop_follow_deal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare o horsegpt.shop_orders%rowtype;
begin
  if new.kind <> 'shop' then return null; end if;
  select * into o from horsegpt.shop_orders where deal_id = new.id for update;
  if o.id is null then return null; end if;
  if (new.cancelled_at is not null or new.status = 'refunded') and o.status <> 'cancelled' then
    if o.status <> 'done' and coalesce(new.got_item_at, new.handed_at) is null then perform horsegpt.shop_put_back(o.id); end if;
    if o.code_id is not null then update horsegpt.shop_codes set uses = greatest(uses - 1, 0) where id = o.code_id; end if;
    update horsegpt.shop_orders set status = 'cancelled', paid = false where id = o.id;
  elsif new.status <> 'refunded' and new.cancelled_at is null then
    update horsegpt.shop_orders set paid = new.got_money_at is not null or new.status in ('paid', 'settled'), status = case when new.done_at is not null or new.status = 'settled' then 'done' else status end where id = o.id;
  end if;
  return null;
end $$;
create trigger shop_follow_deal after update on horsegpt.tradingpost_orders for each row execute function horsegpt.shop_follow_deal();

-- A sale at the booth. The money was already taken, so the sale is always kept, at the price and name the till showed, whatever the shop
-- sells today. The phone may have been out of signal: the same key is only ever saved once, and stock never goes under zero.
create or replace function horsegpt.shop_booth_sale(p_shop uuid, p_key text, p_lines jsonb, p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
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
end $$;

create or replace function horsegpt.shop_booth_undo(p_order uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update horsegpt.shop_orders o set status = 'cancelled', paid = false where o.id = p_order and o.kind = 'booth' and o.status = 'done' and horsegpt.shop_is_mine(o.shop_id);
  if not found then raise exception 'HG_NOT_FOUND: sale' using errcode = '22023'; end if;
  perform horsegpt.shop_put_back(p_order);
end $$;

-- ---------- Photos ----------
-- Shop photos and logos sit in the folder of the owner or the page helper who added them (shop_product_save and shop_save check that), and open to whoever can see the product or shop.
create or replace function horsegpt.listing_photo_visible(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (
    split_part(coalesce(p_name, ''), '/', 1) = (select auth.uid())::text
    or exists (select 1 from horsegpt.listings l where l.seller_id::text = split_part(p_name, '/', 1) and l.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_view_listing(l.id))
    or exists (select 1 from horsegpt.shops s where s.logo_path = p_name and horsegpt.can_see_shop(s.id))
    or exists (select 1 from horsegpt.shop_products x where x.photos @> jsonb_build_array(jsonb_build_object('path', p_name)) and horsegpt.can_see_shop(x.shop_id) and (x.status = 'live' or horsegpt.shop_is_mine(x.shop_id))));
$$;

-- ---------- Reading ----------
create or replace function horsegpt.shop_find(p jsonb)
returns table (id uuid, shop_id uuid, shop_name text, title text, category text, photo_path text, low_cents integer, high_cents integer, sold_out boolean, ships boolean, total bigint) language sql stable security definer set search_path = '' as $$
  select x.id, s.id, s.name, x.title, x.category, x.photos -> 0 ->> 'path', v.low, v.high, v.sold_out, s.ships, count(*) over () from horsegpt.shop_products x join horsegpt.shops s on s.id = x.shop_id
    cross join lateral (select min(y.price_cents) low, max(y.price_cents) high, coalesce(bool_and(coalesce(y.stock = 0, false)), false) sold_out from horsegpt.shop_variants y where y.product_id = x.id and not y.gone) v
   where horsegpt.is_member() and x.status = 'live' and v.low is not null and (nullif(p ->> 'shop', '') is null or s.id = (p ->> 'shop')::uuid) and (nullif(p ->> 'category', '') is null or x.category = p ->> 'category')
     and (nullif(btrim(p ->> 'q'), '') is null or x.search @@ websearch_to_tsquery('english', left(p ->> 'q', 120))) and (coalesce(p ->> 'ships', '') <> 'true' or s.ships) and horsegpt.can_see_shop(s.id)
   order by v.sold_out, x.created_at desc limit least(greatest(coalesce(horsegpt.market_num(p ->> 'limit'), 24), 1), 60)::int offset least(greatest(coalesce(horsegpt.market_num(p ->> 'offset'), 0), 0), 5000)::int;
$$;

create or replace function horsegpt.shop_orders_list(p_shop uuid)
returns table (id uuid, number integer, shop_id uuid, shop_name text, kind text, status text, paid boolean, pay_how text, buyer text, pickup boolean, ship_to text, carrier text, tracking text, note text, items_cents integer, off_cents integer, ship_cents integer, total_cents integer, deal_id uuid, deal_problem boolean, sold_at timestamptz, lines jsonb) language sql stable security definer set search_path = '' as $$
  select o.id, o.number, s.id, s.name, o.kind, o.status, o.paid, o.pay_how, coalesce(o.buyer_name, case when o.buyer_id is not null then horsegpt.safe_name(o.buyer_id) end), o.pickup, o.ship_to, o.carrier, o.tracking, o.note, o.items_cents, o.off_cents, o.ship_cents, o.total_cents, o.deal_id, coalesce(t.problem_at is not null, false), o.sold_at,
         (select coalesce(jsonb_agg(jsonb_build_object('title', l.title, 'qty', l.qty, 'price_cents', l.price_cents, 'product_id', l.product_id, 'variant_id', l.variant_id) order by l.title), '[]'::jsonb) from horsegpt.shop_order_lines l where l.order_id = o.id)
    from horsegpt.shop_orders o join horsegpt.shops s on s.id = o.shop_id left join horsegpt.tradingpost_orders t on t.id = o.deal_id
   where horsegpt.is_member() and case when p_shop is null then o.buyer_id = (select auth.uid()) else o.shop_id = p_shop and o.placed_at is not null and horsegpt.shop_is_mine(p_shop) end order by o.created_at desc limit 200;
$$;

create or replace function horsegpt.shop_numbers(p_shop uuid, p_days integer)
returns table (online_cents bigint, booth_cents bigint, orders integer, to_do integer, best jsonb) language sql stable security definer set search_path = '' as $$
  with o as (select * from horsegpt.shop_orders x where x.shop_id = p_shop and horsegpt.shop_is_mine(p_shop) and x.status not in ('cancelled', 'waiting_parent') and x.sold_at > now() - make_interval(days => least(greatest(p_days, 1), 3650)))
  select coalesce(sum(o.total_cents) filter (where o.kind = 'online' and o.paid), 0)::bigint, coalesce(sum(o.total_cents) filter (where o.kind = 'booth'), 0)::bigint, count(*)::int, count(*) filter (where o.status = 'new')::int,
         (select coalesce(jsonb_agg(b), '[]'::jsonb) from (select l.title, sum(l.qty)::int qty from horsegpt.shop_order_lines l where l.order_id in (select id from o) group by 1 order by 2 desc, 1 limit 5) b) from o;
$$;

create or replace function horsegpt.shop_reorder_set(p_product uuid, p_days integer)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if coalesce(p_days, 0) = 0 then delete from horsegpt.shop_reorders where user_id = v_me and product_id = p_product; return; end if;
  if p_days not between 1 and 730 or not exists (select 1 from horsegpt.shop_products x where x.id = p_product and x.status = 'live' and horsegpt.can_see_shop(x.shop_id)) then raise exception 'HG_NOT_FOUND: product' using errcode = '22023'; end if;
  insert into horsegpt.shop_reorders (user_id, product_id, every_days, next_on) values (v_me, p_product, p_days, current_date + p_days) on conflict (user_id, product_id) do update set every_days = excluded.every_days, next_on = excluded.next_on;
end $$;

create or replace function horsegpt.shop_reminders_run()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  for r in update horsegpt.shop_reorders d set next_on = current_date + d.every_days where d.id in (select y.id from horsegpt.shop_reorders y where y.next_on <= current_date limit 200) returning d.user_id, d.product_id loop
    perform horsegpt.notify(r.user_id, 'messages', 'shop_again', 'Time to order again?', x.title, '/shop/product/' || x.id, null, 'shop_product', x.id) from horsegpt.shop_products x where x.id = r.product_id and x.status = 'live';
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- One look for a linked parent: the ads, offers and orders that wait for them, across all their children.
create or replace function horsegpt.market_parent_waiting()
returns table (what text, id uuid, listing_id uuid, title text, cents bigint, child text, at timestamptz, who text, note text, seen text) language sql stable security definer set search_path = '' as $$
  select * from (
    select 'ad', l.id, l.id, l.title, l.price_cents, t.display_name, l.updated_at, null::text, null::text, horsegpt.ad_mark(l) from horsegpt.guardian_my_teens() t join horsegpt.listings l on l.seller_id = t.user_id where l.parent_ok = 'waiting' and l.status = 'active'
    union all select 'offer', o.id, l.id, l.title, o.amount_cents::bigint, t.display_name, o.created_at, null, null, null from horsegpt.guardian_my_teens() t join horsegpt.market_offers o on o.buyer_id = t.user_id join horsegpt.listings l on l.id = o.listing_id where o.status = 'waiting_parent' and o.expires_at > now()
    -- both sides agreed on a price for the child's ad: who is buying, and what they wrote
    union all select 'accept', o.id, l.id, l.title, o.amount_cents::bigint, t.display_name, o.created_at, horsegpt.safe_name(o.buyer_id), o.note, null from horsegpt.guardian_my_teens() t join horsegpt.market_offers o on o.seller_id = t.user_id join horsegpt.listings l on l.id = o.listing_id where o.status = 'waiting_seller_parent' and o.expires_at > now() and l.status = 'active' and horsegpt.is_minor_account(t.user_id)
    union all select 'order', o.id, null, s.name || ': ' || (select string_agg(n.qty || ' x ' || n.title, ', ') from horsegpt.shop_order_lines n where n.order_id = o.id), o.total_cents::bigint, t.display_name, o.created_at, null, null, null from horsegpt.guardian_my_teens() t join horsegpt.shop_orders o on o.buyer_id = t.user_id join horsegpt.shops s on s.id = o.shop_id where o.status = 'waiting_parent'
    union all select 'paper', d.id, null, d.title, t2.amount_cents::bigint, t.display_name, d.created_at, null, null, null from horsegpt.guardian_my_teens() t join horsegpt.dealpapers d on (d.owner_id = t.user_id and d.owner_signed is null) or (d.counterparty_id = t.user_id and d.other_signed is null)
      left join horsegpt.tradingpost_orders t2 on t2.id = d.order_id where d.status = 'draft' and d.body is not null and t2.cancelled_at is null) x order by 7;
$$;

revoke all on function horsegpt.shop_is_mine(uuid), horsegpt.can_see_shop(uuid), horsegpt.can_see_shop_order(uuid), horsegpt.shop_save(jsonb), horsegpt.shop_product_save(uuid, uuid, jsonb), horsegpt.shop_stock_set(uuid, integer), horsegpt.shop_code_save(uuid, jsonb), horsegpt.shop_basket(uuid, jsonb, text, boolean), horsegpt.shop_take_stock(uuid, boolean), horsegpt.shop_put_back(uuid), horsegpt.shop_add_lines(uuid, jsonb), horsegpt.shop_order_place(uuid, jsonb, jsonb), horsegpt.shop_order_start(uuid), horsegpt.shop_order_parent(uuid, boolean), horsegpt.shop_order_move(uuid, text, text, text), horsegpt.shop_follow_deal(), horsegpt.shop_booth_sale(uuid, text, jsonb, jsonb), horsegpt.shop_booth_undo(uuid), horsegpt.shop_find(jsonb), horsegpt.shop_orders_list(uuid), horsegpt.shop_numbers(uuid, integer), horsegpt.shop_reorder_set(uuid, integer), horsegpt.shop_reminders_run(), horsegpt.market_parent_waiting() from public, anon, authenticated;
grant execute on function horsegpt.shop_is_mine(uuid), horsegpt.can_see_shop(uuid), horsegpt.can_see_shop_order(uuid), horsegpt.shop_save(jsonb), horsegpt.shop_product_save(uuid, uuid, jsonb), horsegpt.shop_stock_set(uuid, integer), horsegpt.shop_code_save(uuid, jsonb), horsegpt.shop_basket(uuid, jsonb, text, boolean), horsegpt.shop_order_place(uuid, jsonb, jsonb), horsegpt.shop_order_parent(uuid, boolean), horsegpt.shop_order_move(uuid, text, text, text), horsegpt.shop_booth_sale(uuid, text, jsonb, jsonb), horsegpt.shop_booth_undo(uuid), horsegpt.shop_find(jsonb), horsegpt.shop_orders_list(uuid), horsegpt.shop_numbers(uuid, integer), horsegpt.shop_reorder_set(uuid, integer), horsegpt.market_parent_waiting() to authenticated;
grant execute on function horsegpt.shop_reminders_run() to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('shops', 'id', '{id}', 'listing_offer_order', 'shop', null, 'name', 'owner_id', 'belongs_to', false, true, 'A shop, made a node when first looked up'),
  ('shop_products', 'id', '{id}', 'listing_offer_order', 'shop_product', null, 'title', null, 'belongs_to', false, true, 'A product in a shop, made a node when first looked up'),
  ('shop_variants', 'id', '{id}', 'listing_offer_order', 'shop_variant', null, null, null, 'belongs_to', false, true, 'A size of a product, made a node when first looked up'),
  ('shop_codes', 'id', '{id}', 'listing_offer_order', 'shop_code', null, null, null, 'belongs_to', true, true, 'A shop''s discount code, made a node when first looked up'),
  ('shop_orders', 'id', '{id}', 'listing_offer_order', 'shop_order', null, null, 'buyer_id', 'belongs_to', true, true, 'An order from a shop, made a node when first looked up'),
  ('shop_order_lines', 'id', '{id}', 'listing_offer_order', 'shop_order_line', null, null, null, 'belongs_to', true, true, 'A line on an order, made a node when first looked up'),
  ('shop_reorders', 'id', '{id}', 'listing_offer_order', 'shop_reorder', null, null, 'user_id', 'belongs_to', true, true, 'A reminder to buy again, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger shops_node after delete on horsegpt.shops for each row execute function core.sync_node_trigger();
create trigger shop_products_node after delete on horsegpt.shop_products for each row execute function core.sync_node_trigger();
create trigger shop_variants_node after delete on horsegpt.shop_variants for each row execute function core.sync_node_trigger();
create trigger shop_codes_node after delete on horsegpt.shop_codes for each row execute function core.sync_node_trigger();
create trigger shop_orders_node after delete on horsegpt.shop_orders for each row execute function core.sync_node_trigger();
create trigger shop_order_lines_node after delete on horsegpt.shop_order_lines for each row execute function core.sync_node_trigger();
create trigger shop_reorders_node after delete on horsegpt.shop_reorders for each row execute function core.sync_node_trigger();

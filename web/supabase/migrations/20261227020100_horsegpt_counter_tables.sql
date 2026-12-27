-- What a feed and tack store keeps beside its Marketplace shop: tax and terms, stock by place, house accounts, special orders,
-- delivery areas and days, and what a member keeps: their store and repeat orders. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261227020100_horsegpt_counter_tables.sql

create table horsegpt.store_setup (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null unique references horsegpt.shops (id) on delete cascade,
  tax_percent numeric(6, 4) not null default 0 check (tax_percent between 0 and 20),
  terms_days integer check (terms_days between 0 and 120),
  statement_day integer check (statement_day between 1 and 28),
  receipt_note text check (char_length(receipt_note) <= 300),
  told_on date,
  created_at timestamptz not null default now()
);
comment on table horsegpt.store_setup is 'A store''s own tax rate, account terms, statement day and receipt words. A shop with a row here uses CounterTop.';

create table horsegpt.store_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null unique references horsegpt.shop_products (id) on delete cascade,
  taxable boolean not null default true,
  vendor text check (char_length(vendor) <= 120),
  cost_cents integer check (cost_cents between 0 and 100000000),
  low_at integer check (low_at between 0 and 1000000)
);
comment on table horsegpt.store_items is 'What only the store sees about a product: taxed or not, who it comes from, what it cost, when it counts as low.';

create table horsegpt.store_places (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  gone boolean not null default false,
  created_at timestamptz not null default now()
);
create index store_places_shop_idx on horsegpt.store_places (shop_id);
comment on table horsegpt.store_places is 'Where a store keeps stock besides its main store, like a hay barn.';

create table horsegpt.store_place_stock (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references horsegpt.store_places (id) on delete cascade,
  variant_id uuid not null references horsegpt.shop_variants (id) on delete cascade,
  qty integer not null default 0 check (qty between 0 and 1000000),
  unique (place_id, variant_id)
);
create index store_place_stock_variant_idx on horsegpt.store_place_stock (variant_id);
comment on table horsegpt.store_place_stock is 'How much of the shop''s count sits at a place. What is in no place is at the main store.';

create table horsegpt.store_accounts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  member_id uuid references auth.users (id) on delete set null,
  -- whose charges these are, kept while there is anything on the account, also after they are taken off it or close their own account
  tied_to uuid,
  client_id uuid references horsegpt.money_clients (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  address text check (char_length(address) <= 300),
  limit_cents bigint check (limit_cents between 0 and 10000000000),
  terms_days integer check (terms_days between 0 and 120),
  exempt_reason text check (char_length(exempt_reason) <= 120),
  exempt_form text check (char_length(exempt_form) <= 120),
  exempt_until date,
  note text check (char_length(note) <= 1000),
  closed_at timestamptz,
  statement_on date,
  created_at timestamptz not null default now()
);
create index store_accounts_shop_idx on horsegpt.store_accounts (shop_id, name);
create unique index store_accounts_member_idx on horsegpt.store_accounts (shop_id, member_id) where member_id is not null;
create index store_accounts_who_idx on horsegpt.store_accounts (member_id) where member_id is not null;
create index store_accounts_client_idx on horsegpt.store_accounts (client_id) where client_id is not null;
comment on table horsegpt.store_accounts is 'House accounts: who can charge at a store and pay later.';

create table horsegpt.store_entries (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references horsegpt.store_accounts (id) on delete cascade,
  kind text not null check (kind in ('charge', 'payment', 'credit')),
  cents bigint not null check (cents > 0),
  used_cents bigint not null default 0 check (used_cents between 0 and cents),
  order_id uuid references horsegpt.shop_orders (id) on delete set null,
  invoice_id uuid references horsegpt.client_invoices (id) on delete set null,
  paid_how text check (paid_how in ('cash', 'check', 'card', 'other')),
  what text not null check (char_length(what) between 1 and 200),
  on_day date not null default current_date,
  over_limit boolean not null default false,
  voided boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create index store_entries_account_idx on horsegpt.store_entries (account_id, created_at desc);
create index store_entries_order_idx on horsegpt.store_entries (order_id) where order_id is not null;
create index store_entries_invoice_idx on horsegpt.store_entries (invoice_id) where invoice_id is not null;
create index store_entries_by_idx on horsegpt.store_entries (created_by) where created_by is not null;
comment on table horsegpt.store_entries is 'Every charge, payment and credit on a house account. A charge gets its invoice when a statement goes out, a credit when it is taken off one.';

create table horsegpt.store_zones (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  fee_cents integer not null default 0 check (fee_cents between 0 and 10000000),
  min_cents integer not null default 0 check (min_cents between 0 and 100000000),
  days integer[] not null default '{}' check (days <@ array[0, 1, 2, 3, 4, 5, 6]),
  gone boolean not null default false,
  created_at timestamptz not null default now()
);
create index store_zones_shop_idx on horsegpt.store_zones (shop_id);
comment on table horsegpt.store_zones is 'Areas a store delivers to, with the fee, the smallest order and the days it goes there. 0 is Sunday.';

create table horsegpt.store_routes (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  on_day date not null,
  created_at timestamptz not null default now(),
  unique (shop_id, on_day)
);
comment on table horsegpt.store_routes is 'A store''s delivery day.';

create table horsegpt.store_stops (
  id uuid primary key default gen_random_uuid(),
  route_id uuid not null references horsegpt.store_routes (id) on delete cascade,
  order_id uuid not null unique references horsegpt.shop_orders (id) on delete cascade,
  place integer not null default 0,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  proof_path text check (char_length(proof_path) <= 300),
  note text check (char_length(note) <= 500),
  missed text check (char_length(missed) <= 300)
);
create index store_stops_route_idx on horsegpt.store_stops (route_id, place);
create index store_stops_by_idx on horsegpt.store_stops (done_by) where done_by is not null;
create index store_stops_proof_idx on horsegpt.store_stops (proof_path) where proof_path is not null;
comment on table horsegpt.store_stops is 'One delivery on a delivery day, with the photo of where it was left.';

create table horsegpt.store_specials (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  account_id uuid references horsegpt.store_accounts (id) on delete set null,
  buyer text not null check (char_length(btrim(buyer)) between 1 and 120),
  phone text check (char_length(phone) <= 40),
  what text not null check (char_length(btrim(what)) between 2 and 200),
  qty integer not null default 1 check (qty between 1 and 9999),
  price_cents integer not null check (price_cents between 0 and 100000000),
  taxable boolean not null default true,
  deposit_cents integer not null default 0 check (deposit_cents >= 0),
  deposit_how text check (deposit_how in ('cash', 'check', 'card', 'other')),
  deposit_back boolean not null default false,
  vendor text check (char_length(vendor) <= 120),
  due_on date,
  note text check (char_length(note) <= 500),
  status text not null default 'ordered' check (status in ('ordered', 'arrived', 'done', 'cancelled')),
  order_id uuid references horsegpt.shop_orders (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (deposit_cents <= price_cents::bigint * qty)
);
create index store_specials_shop_idx on horsegpt.store_specials (shop_id, status, created_at desc);
create index store_specials_account_idx on horsegpt.store_specials (account_id) where account_id is not null;
create index store_specials_order_idx on horsegpt.store_specials (order_id) where order_id is not null;
create index store_specials_by_idx on horsegpt.store_specials (created_by) where created_by is not null;
comment on table horsegpt.store_specials is 'Something a store orders in for one buyer, with the deposit they paid.';

create table horsegpt.store_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  shown boolean not null default true,
  created_at timestamptz not null default now()
);
create index store_members_shop_idx on horsegpt.store_members (shop_id, created_at desc);
comment on table horsegpt.store_members is 'The store a member picked as theirs, and whether the store''s page may list them.';

create table horsegpt.store_repeats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  shop_id uuid not null references horsegpt.shops (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 100),
  every_days integer not null check (every_days between 1 and 365),
  next_on date not null,
  auto boolean not null default false,
  max_cents integer check (max_cents > 0),
  zone_id uuid references horsegpt.store_zones (id) on delete set null,
  ship_to text check (char_length(ship_to) <= 500),
  on_account boolean not null default false,
  paused boolean not null default false,
  told_on date,
  last_order_id uuid references horsegpt.shop_orders (id) on delete set null,
  problem text check (char_length(problem) <= 300),
  created_at timestamptz not null default now()
);
create index store_repeats_user_idx on horsegpt.store_repeats (user_id);
create index store_repeats_shop_idx on horsegpt.store_repeats (shop_id);
create index store_repeats_due_idx on horsegpt.store_repeats (next_on) where not paused;
create index store_repeats_zone_idx on horsegpt.store_repeats (zone_id) where zone_id is not null;
create index store_repeats_last_idx on horsegpt.store_repeats (last_order_id) where last_order_id is not null;
comment on table horsegpt.store_repeats is 'An order a member sends their store again and again, by hand or by itself.';

create table horsegpt.store_barn_links (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references horsegpt.inventory_items (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  variant_id uuid not null references horsegpt.shop_variants (id) on delete cascade,
  qty integer not null default 1 check (qty between 1 and 9999),
  unique (item_id, user_id)
);
create index store_barn_links_user_idx on horsegpt.store_barn_links (user_id);
create index store_barn_links_variant_idx on horsegpt.store_barn_links (variant_id);
comment on table horsegpt.store_barn_links is 'Which store product fills which line of barn stock, so a low line can offer an order.';

-- What a sale needs to know that the shop did not keep. Every old order stays as it is.
alter table horsegpt.shop_orders add column if not exists tax_cents integer not null default 0 check (tax_cents >= 0);
alter table horsegpt.shop_orders add column if not exists exempt_reason text check (char_length(exempt_reason) <= 120);
alter table horsegpt.shop_orders add column if not exists deposit_cents integer not null default 0 check (deposit_cents >= 0);
alter table horsegpt.shop_orders add column if not exists account_id uuid references horsegpt.store_accounts (id) on delete set null;
alter table horsegpt.shop_orders add column if not exists place_id uuid references horsegpt.store_places (id) on delete set null;
alter table horsegpt.shop_orders add column if not exists zone_id uuid references horsegpt.store_zones (id) on delete set null;
alter table horsegpt.shop_orders add column if not exists deliver_on date;
create index if not exists shop_orders_account_idx on horsegpt.shop_orders (account_id) where account_id is not null;
create index if not exists shop_orders_place_idx on horsegpt.shop_orders (place_id) where place_id is not null;
create index if not exists shop_orders_zone_idx on horsegpt.shop_orders (zone_id) where zone_id is not null;

alter table horsegpt.store_setup enable row level security;
alter table horsegpt.store_setup force row level security;
create policy store_setup_read on horsegpt.store_setup for select to authenticated using (horsegpt.can_see_shop(shop_id));
alter table horsegpt.store_items enable row level security;
alter table horsegpt.store_items force row level security;
create policy store_items_read on horsegpt.store_items for select to authenticated using (exists (select 1 from horsegpt.shop_products p where p.id = product_id and horsegpt.shop_is_mine(p.shop_id)));
alter table horsegpt.store_places enable row level security;
alter table horsegpt.store_places force row level security;
create policy store_places_read on horsegpt.store_places for select to authenticated using (horsegpt.shop_is_mine(shop_id));
alter table horsegpt.store_place_stock enable row level security;
alter table horsegpt.store_place_stock force row level security;
create policy store_place_stock_read on horsegpt.store_place_stock for select to authenticated using (exists (select 1 from horsegpt.store_places p where p.id = place_id));
alter table horsegpt.store_accounts enable row level security;
alter table horsegpt.store_accounts force row level security;
create policy store_accounts_read on horsegpt.store_accounts for select to authenticated using (horsegpt.shop_is_mine(shop_id));
alter table horsegpt.store_entries enable row level security;
alter table horsegpt.store_entries force row level security;
create policy store_entries_read on horsegpt.store_entries for select to authenticated using (exists (select 1 from horsegpt.store_accounts a where a.id = account_id));
alter table horsegpt.store_zones enable row level security;
alter table horsegpt.store_zones force row level security;
create policy store_zones_read on horsegpt.store_zones for select to authenticated using (horsegpt.can_see_shop(shop_id));
alter table horsegpt.store_routes enable row level security;
alter table horsegpt.store_routes force row level security;
create policy store_routes_read on horsegpt.store_routes for select to authenticated using (horsegpt.shop_is_mine(shop_id));
alter table horsegpt.store_stops enable row level security;
alter table horsegpt.store_stops force row level security;
create policy store_stops_read on horsegpt.store_stops for select to authenticated using (horsegpt.can_see_shop_order(order_id));
alter table horsegpt.store_specials enable row level security;
alter table horsegpt.store_specials force row level security;
create policy store_specials_read on horsegpt.store_specials for select to authenticated using (horsegpt.shop_is_mine(shop_id));
alter table horsegpt.store_members enable row level security;
alter table horsegpt.store_members force row level security;
create policy store_members_read on horsegpt.store_members for select to authenticated using (user_id = (select auth.uid()) or horsegpt.shop_is_mine(shop_id));
alter table horsegpt.store_repeats enable row level security;
alter table horsegpt.store_repeats force row level security;
create policy store_repeats_read on horsegpt.store_repeats for select to authenticated using (user_id = (select auth.uid()));
alter table horsegpt.store_barn_links enable row level security;
alter table horsegpt.store_barn_links force row level security;
create policy store_barn_links_read on horsegpt.store_barn_links for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.store_setup, horsegpt.store_items, horsegpt.store_places, horsegpt.store_place_stock, horsegpt.store_accounts, horsegpt.store_entries, horsegpt.store_zones, horsegpt.store_routes, horsegpt.store_stops, horsegpt.store_specials, horsegpt.store_members, horsegpt.store_repeats, horsegpt.store_barn_links from public, anon, authenticated;
grant select on horsegpt.store_setup, horsegpt.store_items, horsegpt.store_places, horsegpt.store_place_stock, horsegpt.store_accounts, horsegpt.store_entries, horsegpt.store_zones, horsegpt.store_routes, horsegpt.store_stops, horsegpt.store_specials, horsegpt.store_members, horsegpt.store_repeats, horsegpt.store_barn_links to authenticated;
grant select, insert, update, delete on horsegpt.store_setup, horsegpt.store_items, horsegpt.store_places, horsegpt.store_place_stock, horsegpt.store_accounts, horsegpt.store_entries, horsegpt.store_zones, horsegpt.store_routes, horsegpt.store_stops, horsegpt.store_specials, horsegpt.store_members, horsegpt.store_repeats, horsegpt.store_barn_links to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('store_setup', 'id', '{id}', 'listing_offer_order', 'store_setup', null, null, null, 'belongs_to', false, true, 'A store''s tax rate and terms, made a node when first looked up'),
  ('store_items', 'id', '{id}', 'listing_offer_order', 'store_item', null, null, null, 'belongs_to', true, true, 'What a store keeps about a product, made a node when first looked up'),
  ('store_places', 'id', '{id}', 'listing_offer_order', 'store_place', null, 'name', null, 'belongs_to', true, true, 'A place a store keeps stock, made a node when first looked up'),
  ('store_place_stock', 'id', '{id}', 'listing_offer_order', 'store_place_stock', null, null, null, 'belongs_to', true, true, 'Stock at a place, made a node when first looked up'),
  ('store_accounts', 'id', '{id}', 'listing_offer_order', 'store_account', null, null, 'member_id', 'belongs_to', true, true, 'A house account at a store, made a node when first looked up'),
  ('store_entries', 'id', '{id}', 'listing_offer_order', 'store_entry', null, null, null, 'belongs_to', true, true, 'A charge or payment on a house account, made a node when first looked up'),
  ('store_zones', 'id', '{id}', 'listing_offer_order', 'store_zone', null, 'name', null, 'belongs_to', false, true, 'An area a store delivers to, made a node when first looked up'),
  ('store_routes', 'id', '{id}', 'listing_offer_order', 'store_route', null, null, null, 'belongs_to', true, true, 'A store''s delivery day, made a node when first looked up'),
  ('store_stops', 'id', '{id}', 'listing_offer_order', 'store_stop', null, null, null, 'belongs_to', true, true, 'One delivery on a delivery day, made a node when first looked up'),
  ('store_specials', 'id', '{id}', 'listing_offer_order', 'store_special', null, null, null, 'belongs_to', true, true, 'Something a store orders in for a buyer, made a node when first looked up'),
  ('store_members', 'id', '{id}', 'listing_offer_order', 'store_member', null, null, 'user_id', 'belongs_to', true, true, 'The store a member picked, made a node when first looked up'),
  ('store_repeats', 'id', '{id}', 'listing_offer_order', 'store_repeat', null, null, 'user_id', 'belongs_to', true, true, 'An order a member repeats, made a node when first looked up'),
  ('store_barn_links', 'id', '{id}', 'listing_offer_order', 'store_barn_link', null, null, 'user_id', 'belongs_to', true, true, 'Which product fills a line of barn stock, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger store_setup_node after delete on horsegpt.store_setup for each row execute function core.sync_node_trigger();
create trigger store_items_node after delete on horsegpt.store_items for each row execute function core.sync_node_trigger();
create trigger store_places_node after delete on horsegpt.store_places for each row execute function core.sync_node_trigger();
create trigger store_place_stock_node after delete on horsegpt.store_place_stock for each row execute function core.sync_node_trigger();
create trigger store_accounts_node after delete on horsegpt.store_accounts for each row execute function core.sync_node_trigger();
create trigger store_entries_node after delete on horsegpt.store_entries for each row execute function core.sync_node_trigger();
create trigger store_zones_node after delete on horsegpt.store_zones for each row execute function core.sync_node_trigger();
create trigger store_routes_node after delete on horsegpt.store_routes for each row execute function core.sync_node_trigger();
create trigger store_stops_node after delete on horsegpt.store_stops for each row execute function core.sync_node_trigger();
create trigger store_specials_node after delete on horsegpt.store_specials for each row execute function core.sync_node_trigger();
create trigger store_members_node after delete on horsegpt.store_members for each row execute function core.sync_node_trigger();
create trigger store_repeats_node after delete on horsegpt.store_repeats for each row execute function core.sync_node_trigger();
create trigger store_barn_links_node after delete on horsegpt.store_barn_links for each row execute function core.sync_node_trigger();

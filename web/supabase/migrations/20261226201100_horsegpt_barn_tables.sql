-- What the barn manager keeps: more about an area, stock item, tool, checklist, feed line, shift and camera, and new tables, each readable only by the
-- barn's own team or the person it is about. No existing access rule changes.
-- Undo: supabase/undo/UNDO_20261226201100_horsegpt_barn_tables.sql
create or replace function horsegpt.barn_horse_mine(p_barn uuid, p_animal uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and horsegpt.animal_in_barn(p_animal, p_barn) and (
    exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()))
    or exists (select 1 from horsegpt.barn_horses h where h.barn_id = p_barn and h.animal_id = p_animal and h.ended_on is null
                and (select auth.uid()) in (h.client_user_id, h.billpayer_user_id)));
$$;
create or replace function horsegpt.barn_event_mine(p_event uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and exists (select 1 from horsegpt.calendar_events e, unnest(e.assignees) who
    where e.id = p_event and (who = (select auth.uid()) or horsegpt.is_linked_parent((select auth.uid()), who)));
$$;
create or replace function horsegpt.barn_person_mine(p_user uuid) returns boolean
language sql stable security definer set search_path to '' as $$
  select horsegpt.is_member() and (p_user = (select auth.uid()) or horsegpt.is_linked_parent((select auth.uid()), p_user));
$$;
-- The calendar's own rule for one chore or shift, so what hangs on it is never open to more people than the chore is.
create or replace function horsegpt.barn_event_open(p_event uuid, p_write boolean default false) returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from horsegpt.calendar_events e where e.id = p_event
    and horsegpt.event_can(e.created_by, e.barn_id, e.animal_id, e.area_code, case when p_write then '{}'::uuid[] else e.assignees end, e.visibility, p_write));
$$;
revoke all on function horsegpt.barn_horse_mine(uuid, uuid), horsegpt.barn_event_mine(uuid), horsegpt.barn_person_mine(uuid), horsegpt.barn_event_open(uuid, boolean) from public, anon;
grant execute on function horsegpt.barn_horse_mine(uuid, uuid), horsegpt.barn_event_mine(uuid), horsegpt.barn_person_mine(uuid), horsegpt.barn_event_open(uuid, boolean) to authenticated, service_role;

create table if not exists horsegpt.barn_sites (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind_key text not null default 'other' check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  town text check (char_length(town) <= 80),
  address text check (char_length(address) <= 200),
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  notes text check (char_length(notes) <= 1000),
  sort integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_sites_barn_idx on horsegpt.barn_sites (barn_id);
create table if not exists horsegpt.barn_member_cards (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  title_key text check (char_length(title_key) <= 40),
  site_ids uuid[] not null default '{}',
  notes text check (char_length(notes) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barn_id, user_id)
);
create index if not exists barn_member_cards_user_id_idx on horsegpt.barn_member_cards (user_id);
create table if not exists horsegpt.barn_rules (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  operation_key text check (operation_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  fence_on boolean not null default false,
  fence_feet integer check (fence_feet between 100 and 26400),
  overtime_hours numeric(5, 1) check (overtime_hours between 1 and 168),
  break_hours numeric(4, 1) check (break_hours between 1 and 24),
  billing_day smallint check (billing_day between 1 and 28),
  mares_apart boolean not null default false,
  house_rules text check (char_length(house_rules) <= 4000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barn_id)
);
create table if not exists horsegpt.barn_pins (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  site_id uuid references horsegpt.barn_sites (id) on delete set null,
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  kind_key text not null default 'other' check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  lat numeric(9, 6) check (lat between -90 and 90),
  lng numeric(9, 6) check (lng between -180 and 180),
  note text check (char_length(note) <= 500),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 30),
  has_code boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_pins_barn_idx on horsegpt.barn_pins (barn_id);
create index if not exists barn_pins_site_id_idx on horsegpt.barn_pins (site_id);
create index if not exists barn_pins_place_id_idx on horsegpt.barn_pins (place_id);
create table if not exists horsegpt.barn_files (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  site_id uuid references horsegpt.barn_sites (id) on delete set null,
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  kind text not null default 'photo' check (kind in ('photo', 'blueprint', 'paper')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  path text not null check (char_length(path) <= 400),
  on_map boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_files_barn_idx on horsegpt.barn_files (barn_id);
create index if not exists barn_files_site_id_idx on horsegpt.barn_files (site_id);
create index if not exists barn_files_place_id_idx on horsegpt.barn_files (place_id);
create table if not exists horsegpt.barn_horse_cards (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  turnout_gear text check (char_length(turnout_gear) <= 300),
  handling text check (char_length(handling) <= 1000),
  board_note text check (char_length(board_note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (barn_id, animal_id)
);
create index if not exists barn_horse_cards_animal_id_idx on horsegpt.barn_horse_cards (animal_id);
create table if not exists horsegpt.barn_horse_jobs (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  duty_key text not null default 'other' check (duty_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  user_id uuid references auth.users (id) on delete set null,
  days smallint[] not null default '{0,1,2,3,4,5,6}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  at_time time,
  minutes integer check (minutes between 1 and 1440),
  note text check (char_length(note) <= 500),
  active boolean not null default true,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_horse_jobs_barn_idx on horsegpt.barn_horse_jobs (barn_id);
create index if not exists barn_horse_jobs_animal_id_idx on horsegpt.barn_horse_jobs (animal_id);
create index if not exists barn_horse_jobs_user_id_idx on horsegpt.barn_horse_jobs (user_id);
create table if not exists horsegpt.barn_job_ticks (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  job_id uuid not null references horsegpt.barn_horse_jobs (id) on delete cascade,
  on_date date not null,
  minutes integer check (minutes between 1 and 1440),
  note text check (char_length(note) <= 500),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, on_date)
);
create index if not exists barn_job_ticks_barn_idx on horsegpt.barn_job_ticks (barn_id);
create index if not exists barn_job_ticks_job_id_idx on horsegpt.barn_job_ticks (job_id);
create table if not exists horsegpt.barn_keep_apart (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_a uuid not null references horsegpt.animals (id) on delete cascade,
  animal_b uuid not null references horsegpt.animals (id) on delete cascade,
  reason text check (char_length(reason) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (animal_a < animal_b),
  unique (barn_id, animal_a, animal_b)
);
create index if not exists barn_keep_apart_animal_a_idx on horsegpt.barn_keep_apart (animal_a);
create index if not exists barn_keep_apart_animal_b_idx on horsegpt.barn_keep_apart (animal_b);
create table if not exists horsegpt.turnout_ticks (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  group_id uuid not null references horsegpt.turnout_groups (id) on delete cascade,
  on_date date not null,
  out_at timestamptz,
  out_by uuid references auth.users (id) on delete set null,
  in_at timestamptz,
  in_by uuid references auth.users (id) on delete set null,
  kept_in text check (char_length(kept_in) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, on_date)
);
create index if not exists turnout_ticks_barn_idx on horsegpt.turnout_ticks (barn_id);
create index if not exists turnout_ticks_group_id_idx on horsegpt.turnout_ticks (group_id);
create table if not exists horsegpt.chore_details (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  event_id uuid not null unique references horsegpt.calendar_events (id) on delete cascade,
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  count_total integer check (count_total between 1 and 10000),
  needs_photo boolean not null default false,
  for_kids boolean not null default false,
  points integer not null default 0 check (points between 0 and 1000),
  for_title text check (char_length(for_title) <= 40),
  client_user_id uuid references auth.users (id) on delete set null,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  charge_cents bigint check (charge_cents between 0 and 100000000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chore_details_barn_idx on horsegpt.chore_details (barn_id);
create index if not exists chore_details_place_id_idx on horsegpt.chore_details (place_id);
create index if not exists chore_details_animal_id_idx on horsegpt.chore_details (animal_id);
create index if not exists chore_details_client_user_id_idx on horsegpt.chore_details (client_user_id);
create table if not exists horsegpt.chore_reports (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  event_id uuid not null references horsegpt.calendar_events (id) on delete cascade,
  occurs_at timestamptz not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  state text not null default 'done' check (state in ('doing', 'done')),
  count_done integer check (count_done between 0 and 10000),
  photo_path text check (char_length(photo_path) <= 400),
  note text check (char_length(note) <= 500),
  points integer not null default 0 check (points between 0 and 1000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, occurs_at, user_id)
);
create index if not exists chore_reports_barn_idx on horsegpt.chore_reports (barn_id);
create index if not exists chore_reports_event_id_idx on horsegpt.chore_reports (event_id);
create index if not exists chore_reports_user_id_idx on horsegpt.chore_reports (user_id);
create table if not exists horsegpt.shift_templates (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  starts time not null,
  ends time not null,
  days smallint[] not null default '{1,2,3,4,5}' check (days <@ array[0,1,2,3,4,5,6]::smallint[]),
  people integer not null default 1 check (people between 1 and 100),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends > starts)
);
create index if not exists shift_templates_barn_idx on horsegpt.shift_templates (barn_id);
create table if not exists horsegpt.shift_swaps (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  event_id uuid not null references horsegpt.calendar_events (id) on delete cascade,
  occurs_at timestamptz not null,
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid references auth.users (id) on delete cascade,
  state text not null default 'open' check (state in ('open', 'taken', 'approved', 'refused', 'dropped')),
  note text check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists shift_swaps_barn_idx on horsegpt.shift_swaps (barn_id);
create index if not exists shift_swaps_event_id_idx on horsegpt.shift_swaps (event_id);
create table if not exists horsegpt.stock_moves (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  item_id uuid not null references horsegpt.inventory_items (id) on delete cascade,
  change numeric not null,
  left_after numeric not null,
  why text not null default 'count' check (why in ('count', 'bought', 'used', 'moved', 'harvest', 'sold', 'lost')),
  note text check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stock_moves_barn_idx on horsegpt.stock_moves (barn_id);
create index if not exists stock_moves_item_id_idx on horsegpt.stock_moves (item_id);
create table if not exists horsegpt.stock_orders (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  state text not null default 'list' check (state in ('list', 'ordered', 'received')),
  supplier text check (char_length(supplier) <= 120),
  note text check (char_length(note) <= 1000),
  ordered_on date,
  received_on date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stock_orders_barn_idx on horsegpt.stock_orders (barn_id);
create table if not exists horsegpt.stock_order_lines (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  order_id uuid not null references horsegpt.stock_orders (id) on delete cascade,
  item_id uuid references horsegpt.inventory_items (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  amount numeric not null check (amount > 0),
  unit text check (char_length(unit) <= 20),
  cost_cents bigint check (cost_cents between 0 and 100000000),
  got numeric check (got >= 0),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists stock_order_lines_barn_idx on horsegpt.stock_order_lines (barn_id);
create index if not exists stock_order_lines_order_id_idx on horsegpt.stock_order_lines (order_id);
create index if not exists stock_order_lines_item_id_idx on horsegpt.stock_order_lines (item_id);
create table if not exists horsegpt.barn_repairs (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  place_id uuid references horsegpt.barn_places (id) on delete set null,
  equipment_id uuid references horsegpt.equipment (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  details text check (char_length(details) <= 2000),
  priority smallint not null default 2 check (priority between 1 and 4),
  state text not null default 'open' check (state in ('open', 'doing', 'waiting', 'done')),
  user_id uuid references auth.users (id) on delete set null,
  outside_pro text check (char_length(outside_pro) <= 120),
  due_on date,
  cost_cents bigint check (cost_cents between 0 and 100000000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 30),
  repeat_every text not null default 'none' check (repeat_every in ('none', 'daily', 'weekly', 'monthly', 'quarterly', 'yearly', 'days')),
  repeat_days integer check (repeat_days between 1 and 3650),
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  from_repair uuid references horsegpt.barn_repairs (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_repairs_barn_idx on horsegpt.barn_repairs (barn_id);
create index if not exists barn_repairs_place_id_idx on horsegpt.barn_repairs (place_id);
create index if not exists barn_repairs_equipment_id_idx on horsegpt.barn_repairs (equipment_id);
create index if not exists barn_repairs_from_repair_idx on horsegpt.barn_repairs (from_repair);
create index if not exists barn_repairs_user_id_idx on horsegpt.barn_repairs (user_id);
create table if not exists horsegpt.field_jobs (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  place_id uuid not null references horsegpt.barn_places (id) on delete cascade,
  job_key text not null default 'other' check (job_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  on_date date not null,
  at_time time,
  hours numeric(6, 2) check (hours between 0 and 1000),
  user_id uuid references auth.users (id) on delete set null,
  equipment_id uuid references horsegpt.equipment (id) on delete set null,
  note text check (char_length(note) <= 500),
  cutting smallint check (cutting between 1 and 12),
  bales numeric check (bales between 0 and 1000000),
  stock_item_id uuid references horsegpt.inventory_items (id) on delete set null,
  done_at timestamptz,
  done_by uuid references auth.users (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists field_jobs_barn_idx on horsegpt.field_jobs (barn_id);
create index if not exists field_jobs_place_id_idx on horsegpt.field_jobs (place_id);
create index if not exists field_jobs_equipment_id_idx on horsegpt.field_jobs (equipment_id);
create index if not exists field_jobs_stock_item_id_idx on horsegpt.field_jobs (stock_item_id);
create index if not exists field_jobs_user_id_idx on horsegpt.field_jobs (user_id);
create table if not exists horsegpt.boarder_requests (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  client_user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind_key text not null default 'other' check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  details text check (char_length(details) <= 1000),
  wanted_on date,
  state text not null default 'asked' check (state in ('asked', 'yes', 'no', 'done', 'dropped')),
  price_cents bigint check (price_cents between 0 and 100000000),
  answer text check (char_length(answer) <= 500),
  event_id uuid references horsegpt.calendar_events (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists boarder_requests_barn_idx on horsegpt.boarder_requests (barn_id);
create index if not exists boarder_requests_animal_id_idx on horsegpt.boarder_requests (animal_id);
create index if not exists boarder_requests_event_id_idx on horsegpt.boarder_requests (event_id);
create index if not exists boarder_requests_client_user_id_idx on horsegpt.boarder_requests (client_user_id);
create table if not exists horsegpt.barn_charges (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  client_user_id uuid not null references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  description text not null check (char_length(btrim(description)) between 1 and 200),
  cents bigint not null check (cents between 0 and 100000000),
  on_date date not null default current_date,
  from_kind text not null default 'other' check (from_kind in ('chore', 'request', 'feed', 'other')),
  from_id uuid,
  invoice_id uuid references horsegpt.client_invoices (id) on delete set null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_charges_barn_idx on horsegpt.barn_charges (barn_id);
create index if not exists barn_charges_animal_id_idx on horsegpt.barn_charges (animal_id);
create index if not exists barn_charges_invoice_id_idx on horsegpt.barn_charges (invoice_id);
create index if not exists barn_charges_client_user_id_idx on horsegpt.barn_charges (client_user_id);
create table if not exists horsegpt.area_bookings (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  place_id uuid not null references horsegpt.barn_places (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  note text check (char_length(note) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists area_bookings_barn_idx on horsegpt.area_bookings (barn_id);
create index if not exists area_bookings_place_id_idx on horsegpt.area_bookings (place_id);
create index if not exists area_bookings_user_id_idx on horsegpt.area_bookings (user_id);
create table if not exists horsegpt.barn_links (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  child_barn uuid not null references horsegpt.profiles (id) on delete cascade,
  state text not null default 'asked' check (state in ('asked', 'linked', 'refused')),
  answered_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (child_barn <> barn_id),
  unique (barn_id, child_barn)
);
create index if not exists barn_links_child_barn_idx on horsegpt.barn_links (child_barn);
create table if not exists horsegpt.barn_screens (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  code text check (code ~ '^[0-9A-Z]{6}$'),
  secret_hash text not null unique,
  name text check (char_length(name) <= 60),
  visitor_mark text,
  paired_at timestamptz,
  ends_at timestamptz not null,
  seen_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists barn_screens_barn_idx on horsegpt.barn_screens (barn_id);
create table if not exists horsegpt.barn_pin_codes (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null unique references horsegpt.barn_pins (id) on delete cascade,
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 60),
  set_by uuid references auth.users (id) on delete set null,
  set_at timestamptz not null default now()
);
create table if not exists horsegpt.barn_code_looks (
  id uuid primary key default gen_random_uuid(),
  pin_id uuid not null references horsegpt.barn_pins (id) on delete cascade,
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  at timestamptz not null default now()
);
create table if not exists horsegpt.barn_staff_pins (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  pin_hash text not null,
  set_at timestamptz not null default now(),
  unique (barn_id, user_id)
);
create table if not exists horsegpt.barn_kiosk_misses (
  id uuid primary key default gen_random_uuid(),
  barn_id uuid not null references horsegpt.profiles (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create table if not exists horsegpt.barn_announcement_reads (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references horsegpt.barn_announcements (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  unique (announcement_id, user_id)
);
create table if not exists horsegpt.pinned_farms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  farm_id uuid not null references horsegpt.profiles (id) on delete cascade,
  sort integer not null default 0,
  at timestamptz not null default now(),
  unique (user_id, farm_id)
);
create index if not exists barn_code_looks_pin_idx on horsegpt.barn_code_looks (pin_id, at desc);
create index if not exists barn_pin_codes_barn_idx on horsegpt.barn_pin_codes (barn_id);
create index if not exists barn_code_looks_barn_idx on horsegpt.barn_code_looks (barn_id);
create index if not exists barn_staff_pins_user_idx on horsegpt.barn_staff_pins (user_id);
create index if not exists barn_kiosk_misses_barn_idx on horsegpt.barn_kiosk_misses (barn_id, at desc);
create index if not exists barn_kiosk_misses_user_idx on horsegpt.barn_kiosk_misses (user_id) where user_id is not null;
create index if not exists barn_announcement_reads_user_idx on horsegpt.barn_announcement_reads (user_id);
create index if not exists pinned_farms_farm_idx on horsegpt.pinned_farms (farm_id);
create unique index if not exists barn_screens_code_uidx on horsegpt.barn_screens (code) where code is not null;
create index if not exists area_bookings_when_idx on horsegpt.area_bookings (place_id, starts_at);
create index if not exists stock_moves_when_idx on horsegpt.stock_moves (barn_id, created_at desc);

alter table horsegpt.barn_places
  add column if not exists site_id uuid references horsegpt.barn_sites (id) on delete set null,
  add column if not exists kind_key text check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column if not exists also_key text check (also_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column if not exists used_as text check (used_as ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column if not exists acres numeric(10, 2) check (acres between 0 and 1000000),
  add column if not exists fence_feet integer check (fence_feet between 0 and 10000000),
  add column if not exists outline jsonb check (jsonb_typeof(outline) = 'array' and jsonb_array_length(outline) <= 2000),
  add column if not exists bookable boolean not null default false,
  add column if not exists sort integer not null default 0;
create index if not exists barn_places_site_idx on horsegpt.barn_places (site_id) where site_id is not null;
alter table horsegpt.inventory_items
  add column if not exists site_id uuid references horsegpt.barn_sites (id) on delete set null,
  add column if not exists reorder_at numeric check (reorder_at >= 0),
  add column if not exists last_bought_on date,
  add column if not exists last_bought_from text check (char_length(last_bought_from) <= 120),
  add column if not exists last_price_cents bigint check (last_price_cents between 0 and 100000000),
  add column if not exists sell_cents bigint check (sell_cents between 0 and 100000000),
  add column if not exists business text check (char_length(business) <= 80),
  add column if not exists photo_path text check (char_length(photo_path) <= 400),
  add column if not exists scoop_ounces numeric(8, 2) check (scoop_ounces between 0.01 and 10000);
create index if not exists inventory_items_site_idx on horsegpt.inventory_items (site_id) where site_id is not null;
alter table horsegpt.equipment
  add column if not exists site_id uuid references horsegpt.barn_sites (id) on delete set null,
  add column if not exists kind_key text check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column if not exists state text not null default 'here' check (state in ('here', 'lent', 'repair', 'stolen', 'sold')),
  add column if not exists meter numeric(10, 1) check (meter between 0 and 100000000),
  add column if not exists meter_unit text not null default 'hours' check (meter_unit in ('hours', 'miles')),
  add column if not exists service_every numeric(10, 1) check (service_every between 1 and 1000000),
  add column if not exists service_days integer check (service_days between 1 and 3650),
  add column if not exists serviced_at numeric(10, 1) check (serviced_at between 0 and 100000000),
  add column if not exists serviced_on date;
create index if not exists equipment_site_idx on horsegpt.equipment (site_id) where site_id is not null;
alter table horsegpt.checklists
  add column if not exists kind_key text check (kind_key ~ '^[a-z][a-z0-9_]{0,39}$'),
  add column if not exists in_order boolean not null default false,
  add column if not exists repeat_every text not null default 'daily' check (repeat_every in ('daily', 'monthly', 'quarterly', 'yearly', 'days', 'none')),
  add column if not exists repeat_days integer check (repeat_days between 2 and 3650),
  add column if not exists starts_on date,
  add column if not exists place_id uuid references horsegpt.barn_places (id) on delete set null;
create index if not exists checklists_place_idx on horsegpt.checklists (place_id) where place_id is not null;
alter table horsegpt.feed_items
  add column if not exists amount_to numeric check (amount_to > 0),
  add column if not exists mix_step smallint check (mix_step between 1 and 20),
  add column if not exists stock_item_id uuid references horsegpt.inventory_items (id) on delete set null;
create index if not exists feed_items_stock_idx on horsegpt.feed_items (stock_item_id) where stock_item_id is not null;
alter table horsegpt.time_entries
  add column if not exists job text check (char_length(job) <= 80),
  add column if not exists away_why text check (char_length(away_why) <= 300),
  add column if not exists on_tablet boolean not null default false;
alter table horsegpt.barn_cameras add column if not exists place_id uuid references horsegpt.barn_places (id) on delete set null;
create index if not exists barn_cameras_place_idx on horsegpt.barn_cameras (place_id) where place_id is not null;

alter table horsegpt.barn_sites enable row level security;
alter table horsegpt.barn_sites force row level security;
alter table horsegpt.barn_member_cards enable row level security;
alter table horsegpt.barn_member_cards force row level security;
alter table horsegpt.barn_rules enable row level security;
alter table horsegpt.barn_rules force row level security;
alter table horsegpt.barn_pins enable row level security;
alter table horsegpt.barn_pins force row level security;
alter table horsegpt.barn_files enable row level security;
alter table horsegpt.barn_files force row level security;
alter table horsegpt.barn_horse_cards enable row level security;
alter table horsegpt.barn_horse_cards force row level security;
alter table horsegpt.barn_horse_jobs enable row level security;
alter table horsegpt.barn_horse_jobs force row level security;
alter table horsegpt.barn_job_ticks enable row level security;
alter table horsegpt.barn_job_ticks force row level security;
alter table horsegpt.barn_keep_apart enable row level security;
alter table horsegpt.barn_keep_apart force row level security;
alter table horsegpt.turnout_ticks enable row level security;
alter table horsegpt.turnout_ticks force row level security;
alter table horsegpt.chore_details enable row level security;
alter table horsegpt.chore_details force row level security;
alter table horsegpt.chore_reports enable row level security;
alter table horsegpt.chore_reports force row level security;
alter table horsegpt.shift_templates enable row level security;
alter table horsegpt.shift_templates force row level security;
alter table horsegpt.shift_swaps enable row level security;
alter table horsegpt.shift_swaps force row level security;
alter table horsegpt.stock_moves enable row level security;
alter table horsegpt.stock_moves force row level security;
alter table horsegpt.stock_orders enable row level security;
alter table horsegpt.stock_orders force row level security;
alter table horsegpt.stock_order_lines enable row level security;
alter table horsegpt.stock_order_lines force row level security;
alter table horsegpt.barn_repairs enable row level security;
alter table horsegpt.barn_repairs force row level security;
alter table horsegpt.field_jobs enable row level security;
alter table horsegpt.field_jobs force row level security;
alter table horsegpt.boarder_requests enable row level security;
alter table horsegpt.boarder_requests force row level security;
alter table horsegpt.barn_charges enable row level security;
alter table horsegpt.barn_charges force row level security;
alter table horsegpt.area_bookings enable row level security;
alter table horsegpt.area_bookings force row level security;
alter table horsegpt.barn_links enable row level security;
alter table horsegpt.barn_links force row level security;
alter table horsegpt.barn_screens enable row level security;
alter table horsegpt.barn_screens force row level security;
alter table horsegpt.barn_pin_codes enable row level security;
alter table horsegpt.barn_pin_codes force row level security;
alter table horsegpt.barn_code_looks enable row level security;
alter table horsegpt.barn_code_looks force row level security;
alter table horsegpt.barn_staff_pins enable row level security;
alter table horsegpt.barn_staff_pins force row level security;
alter table horsegpt.barn_kiosk_misses enable row level security;
alter table horsegpt.barn_kiosk_misses force row level security;
alter table horsegpt.barn_announcement_reads enable row level security;
alter table horsegpt.barn_announcement_reads force row level security;
alter table horsegpt.pinned_farms enable row level security;
alter table horsegpt.pinned_farms force row level security;
revoke all on horsegpt.barn_sites, horsegpt.barn_member_cards, horsegpt.barn_rules, horsegpt.barn_pins, horsegpt.barn_files, horsegpt.barn_horse_cards, horsegpt.barn_horse_jobs, horsegpt.barn_job_ticks, horsegpt.barn_keep_apart, horsegpt.turnout_ticks, horsegpt.chore_details, horsegpt.chore_reports, horsegpt.shift_templates, horsegpt.shift_swaps, horsegpt.stock_moves, horsegpt.stock_orders, horsegpt.stock_order_lines, horsegpt.barn_repairs, horsegpt.field_jobs, horsegpt.boarder_requests, horsegpt.barn_charges, horsegpt.area_bookings, horsegpt.barn_links, horsegpt.barn_screens, horsegpt.barn_pin_codes, horsegpt.barn_code_looks, horsegpt.barn_staff_pins, horsegpt.barn_kiosk_misses, horsegpt.barn_announcement_reads, horsegpt.pinned_farms from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.barn_sites, horsegpt.barn_member_cards, horsegpt.barn_rules, horsegpt.barn_pins, horsegpt.barn_files, horsegpt.barn_horse_cards, horsegpt.barn_horse_jobs, horsegpt.barn_job_ticks, horsegpt.barn_keep_apart, horsegpt.turnout_ticks, horsegpt.chore_details, horsegpt.chore_reports, horsegpt.shift_templates, horsegpt.shift_swaps, horsegpt.stock_moves, horsegpt.stock_orders, horsegpt.stock_order_lines, horsegpt.barn_repairs, horsegpt.field_jobs, horsegpt.boarder_requests, horsegpt.barn_charges, horsegpt.area_bookings, horsegpt.barn_links, horsegpt.barn_screens, horsegpt.barn_pin_codes, horsegpt.barn_code_looks, horsegpt.barn_staff_pins, horsegpt.barn_kiosk_misses, horsegpt.barn_announcement_reads, horsegpt.pinned_farms to service_role;
create policy barn_sites_see on horsegpt.barn_sites for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_sites_add on horsegpt.barn_sites for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy barn_sites_change on horsegpt.barn_sites for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy barn_sites_remove on horsegpt.barn_sites for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.barn_sites to authenticated;
create policy barn_member_cards_see on horsegpt.barn_member_cards for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_member_cards_add on horsegpt.barn_member_cards for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'manage'));
create policy barn_member_cards_change on horsegpt.barn_member_cards for update to authenticated using (horsegpt.barn_can(barn_id, 'manage')) with check (horsegpt.barn_can(barn_id, 'manage'));
create policy barn_member_cards_remove on horsegpt.barn_member_cards for delete to authenticated using (horsegpt.barn_can(barn_id, 'manage'));
grant select, insert, update, delete on horsegpt.barn_member_cards to authenticated;
create policy barn_rules_see on horsegpt.barn_rules for select to authenticated using (horsegpt.barn_can(barn_id, 'any'));
create policy barn_rules_add on horsegpt.barn_rules for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'manage'));
create policy barn_rules_change on horsegpt.barn_rules for update to authenticated using (horsegpt.barn_can(barn_id, 'manage')) with check (horsegpt.barn_can(barn_id, 'manage'));
create policy barn_rules_remove on horsegpt.barn_rules for delete to authenticated using (horsegpt.barn_can(barn_id, 'owner'));
grant select, insert, update, delete on horsegpt.barn_rules to authenticated;
create policy barn_pins_see on horsegpt.barn_pins for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_pins_add on horsegpt.barn_pins for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy barn_pins_change on horsegpt.barn_pins for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy barn_pins_remove on horsegpt.barn_pins for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.barn_pins to authenticated;
create policy barn_files_see on horsegpt.barn_files for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_files_add on horsegpt.barn_files for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy barn_files_change on horsegpt.barn_files for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy barn_files_remove on horsegpt.barn_files for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.barn_files to authenticated;
create policy barn_horse_cards_see on horsegpt.barn_horse_cards for select to authenticated using ((horsegpt.barn_can(barn_id, 'team') and horsegpt.can_see_horse(animal_id)) or horsegpt.barn_horse_mine(barn_id, animal_id));
create policy barn_horse_cards_add on horsegpt.barn_horse_cards for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
create policy barn_horse_cards_change on horsegpt.barn_horse_cards for update to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id)) with check (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
create policy barn_horse_cards_remove on horsegpt.barn_horse_cards for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
grant select, insert, update, delete on horsegpt.barn_horse_cards to authenticated;
create policy barn_horse_jobs_see on horsegpt.barn_horse_jobs for select to authenticated using ((horsegpt.barn_can(barn_id, 'team') and horsegpt.can_see_horse(animal_id)) or horsegpt.barn_horse_mine(barn_id, animal_id));
create policy barn_horse_jobs_add on horsegpt.barn_horse_jobs for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
create policy barn_horse_jobs_change on horsegpt.barn_horse_jobs for update to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id)) with check (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
create policy barn_horse_jobs_remove on horsegpt.barn_horse_jobs for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_id));
grant select, insert, update, delete on horsegpt.barn_horse_jobs to authenticated;
-- A tick is as open as the job it belongs to.
create policy barn_job_ticks_see on horsegpt.barn_job_ticks for select to authenticated using (horsegpt.barn_can(barn_id, 'team') and exists (select 1 from horsegpt.barn_horse_jobs j where j.id = job_id));
create policy barn_job_ticks_add on horsegpt.barn_job_ticks for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team') and exists (select 1 from horsegpt.barn_horse_jobs j where j.id = job_id));
create policy barn_job_ticks_change on horsegpt.barn_job_ticks for update to authenticated using (horsegpt.barn_can(barn_id, 'team') and exists (select 1 from horsegpt.barn_horse_jobs j where j.id = job_id)) with check (horsegpt.barn_can(barn_id, 'team') and exists (select 1 from horsegpt.barn_horse_jobs j where j.id = job_id));
create policy barn_job_ticks_remove on horsegpt.barn_job_ticks for delete to authenticated using (horsegpt.barn_can(barn_id, 'team') and exists (select 1 from horsegpt.barn_horse_jobs j where j.id = job_id));
grant select, insert, update, delete on horsegpt.barn_job_ticks to authenticated;
create policy barn_keep_apart_see on horsegpt.barn_keep_apart for select to authenticated using (horsegpt.barn_can(barn_id, 'team') and horsegpt.can_see_horse(animal_a) and horsegpt.can_see_horse(animal_b));
create policy barn_keep_apart_add on horsegpt.barn_keep_apart for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_a) and horsegpt.can_edit_horse(animal_b));
create policy barn_keep_apart_change on horsegpt.barn_keep_apart for update to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_a) and horsegpt.can_edit_horse(animal_b)) with check (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_a) and horsegpt.can_edit_horse(animal_b));
create policy barn_keep_apart_remove on horsegpt.barn_keep_apart for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.can_edit_horse(animal_a) and horsegpt.can_edit_horse(animal_b));
grant select, insert, update, delete on horsegpt.barn_keep_apart to authenticated;
create policy turnout_ticks_see on horsegpt.turnout_ticks for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy turnout_ticks_add on horsegpt.turnout_ticks for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team'));
create policy turnout_ticks_change on horsegpt.turnout_ticks for update to authenticated using (horsegpt.barn_can(barn_id, 'team')) with check (horsegpt.barn_can(barn_id, 'team'));
create policy turnout_ticks_remove on horsegpt.turnout_ticks for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.turnout_ticks to authenticated;
create policy chore_details_see on horsegpt.chore_details for select to authenticated using ((horsegpt.barn_can(barn_id, 'team') and horsegpt.barn_event_open(event_id)) or horsegpt.barn_event_mine(event_id));
create policy chore_details_add on horsegpt.chore_details for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit') and horsegpt.barn_event_open(event_id, true));
create policy chore_details_change on horsegpt.chore_details for update to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.barn_event_open(event_id, true)) with check (horsegpt.barn_can(barn_id, 'edit') and horsegpt.barn_event_open(event_id, true));
create policy chore_details_remove on horsegpt.chore_details for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit') and horsegpt.barn_event_open(event_id, true));
-- Who is billed for a chore, and how much, is read through barn_prices, by people with money access.
grant select (id, barn_id, event_id, place_id, count_total, needs_photo, for_kids, points, for_title, animal_id, created_by, created_at, updated_at), insert, update, delete on horsegpt.chore_details to authenticated;
create policy chore_reports_see on horsegpt.chore_reports for select to authenticated using ((horsegpt.barn_can(barn_id, 'team') and horsegpt.barn_event_open(event_id)) or horsegpt.barn_person_mine(user_id));
grant select on horsegpt.chore_reports to authenticated;
create policy shift_templates_see on horsegpt.shift_templates for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy shift_templates_add on horsegpt.shift_templates for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy shift_templates_change on horsegpt.shift_templates for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy shift_templates_remove on horsegpt.shift_templates for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.shift_templates to authenticated;
create policy shift_swaps_see on horsegpt.shift_swaps for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
grant select on horsegpt.shift_swaps to authenticated;
create policy stock_moves_see on horsegpt.stock_moves for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
grant select on horsegpt.stock_moves to authenticated;
create policy stock_orders_see on horsegpt.stock_orders for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy stock_orders_add on horsegpt.stock_orders for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy stock_orders_change on horsegpt.stock_orders for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy stock_orders_remove on horsegpt.stock_orders for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.stock_orders to authenticated;
create policy stock_order_lines_see on horsegpt.stock_order_lines for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy stock_order_lines_add on horsegpt.stock_order_lines for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy stock_order_lines_change on horsegpt.stock_order_lines for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy stock_order_lines_remove on horsegpt.stock_order_lines for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.stock_order_lines to authenticated;
create policy barn_repairs_see on horsegpt.barn_repairs for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_repairs_add on horsegpt.barn_repairs for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'team'));
create policy barn_repairs_change on horsegpt.barn_repairs for update to authenticated using (horsegpt.barn_can(barn_id, 'team')) with check (horsegpt.barn_can(barn_id, 'team'));
create policy barn_repairs_remove on horsegpt.barn_repairs for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.barn_repairs to authenticated;
create policy field_jobs_see on horsegpt.field_jobs for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy field_jobs_add on horsegpt.field_jobs for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'edit'));
create policy field_jobs_change on horsegpt.field_jobs for update to authenticated using (horsegpt.barn_can(barn_id, 'edit')) with check (horsegpt.barn_can(barn_id, 'edit'));
create policy field_jobs_remove on horsegpt.field_jobs for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select, insert, update, delete on horsegpt.field_jobs to authenticated;
create policy boarder_requests_see on horsegpt.boarder_requests for select to authenticated using (client_user_id = (select auth.uid()) or horsegpt.barn_can(barn_id, 'team'));
grant select (id, barn_id, animal_id, client_user_id, kind_key, details, wanted_on, state, answer, event_id, created_by, created_at, updated_at) on horsegpt.boarder_requests to authenticated;
create policy barn_charges_see on horsegpt.barn_charges for select to authenticated using (horsegpt.barn_can(barn_id, 'money'));
create policy barn_charges_add on horsegpt.barn_charges for insert to authenticated with check (created_by = (select auth.uid()) and horsegpt.barn_can(barn_id, 'money'));
create policy barn_charges_change on horsegpt.barn_charges for update to authenticated using (horsegpt.barn_can(barn_id, 'money')) with check (horsegpt.barn_can(barn_id, 'money'));
create policy barn_charges_remove on horsegpt.barn_charges for delete to authenticated using (horsegpt.barn_can(barn_id, 'money'));
grant select, insert, update, delete on horsegpt.barn_charges to authenticated;
create policy area_bookings_see on horsegpt.area_bookings for select to authenticated using (horsegpt.barn_can(barn_id, 'any'));
create policy area_bookings_remove on horsegpt.area_bookings for delete to authenticated using (user_id = (select auth.uid()) or horsegpt.barn_can(barn_id, 'manage'));
grant select, delete on horsegpt.area_bookings to authenticated;
create policy barn_links_see on horsegpt.barn_links for select to authenticated using (horsegpt.barn_can(barn_id, 'team') or horsegpt.barn_can(child_barn, 'team'));
-- A no stays on the list for the ranch that asked, so it can't be cleared to ask again at once.
create policy barn_links_remove on horsegpt.barn_links for delete to authenticated using ((horsegpt.barn_can(barn_id, 'owner') and state <> 'refused') or horsegpt.barn_can(child_barn, 'owner'));
grant select, delete on horsegpt.barn_links to authenticated;
create policy barn_screens_see on horsegpt.barn_screens for select to authenticated using (horsegpt.barn_can(barn_id, 'team'));
create policy barn_screens_remove on horsegpt.barn_screens for delete to authenticated using (horsegpt.barn_can(barn_id, 'edit'));
grant select (id, barn_id, name, paired_at, ends_at, seen_at, created_by, created_at, updated_at), delete on horsegpt.barn_screens to authenticated;
create policy barn_code_looks_see on horsegpt.barn_code_looks for select to authenticated using (horsegpt.barn_can(barn_id, 'manage'));
grant select on horsegpt.barn_code_looks to authenticated;
create policy barn_announcement_reads_see on horsegpt.barn_announcement_reads for select to authenticated using (user_id = (select auth.uid())
  or exists (select 1 from horsegpt.barn_announcements a where a.id = announcement_id and a.sender_id = (select auth.uid())));
grant select on horsegpt.barn_announcement_reads to authenticated;
create policy pinned_farms_see on horsegpt.pinned_farms for select to authenticated using (user_id = (select auth.uid()));
grant select on horsegpt.pinned_farms to authenticated;
create policy barn_announcement_reads_add on horsegpt.barn_announcement_reads for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.barn_announcements a where a.id = announcement_id));
grant insert on horsegpt.barn_announcement_reads to authenticated;
create policy pinned_farms_add on horsegpt.pinned_farms for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.profiles p where p.id = farm_id and p.kind in ('farm', 'business')));
create policy pinned_farms_remove on horsegpt.pinned_farms for delete to authenticated using (user_id = (select auth.uid()));
grant insert, delete on horsegpt.pinned_farms to authenticated;

-- One check for every table above: the area, location, tool, stock item, horse and person a row names must belong to the same barn.
-- An update is checked for what it changes. When an account, a page or a horse is taken away, the database empties a column on lines whose area, tool or group is gone
-- already, in an order nobody picks; checking the whole line again stopped the removal. A new line, or one that moves, is checked in full.
create or replace function horsegpt.check_barn_parts() returns trigger
language plpgsql security definer set search_path to '' as $$
declare r jsonb := to_jsonb(new); was jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) end; v_barn uuid := (r ->> 'barn_id')::uuid; v_all boolean; k text;
begin
  v_all := tg_op = 'INSERT' or v_barn is distinct from (was ->> 'barn_id')::uuid;
  if tg_op = 'UPDATE' and v_all and coalesce(current_setting('horsegpt.barn_split', true), '') <> 'on' then
    raise exception 'HG_BARN: a record stays at its barn' using errcode = '22023';
  end if;
  if r ->> 'site_id' is not null and (v_all or r ->> 'site_id' is distinct from was ->> 'site_id') and not exists (select 1 from horsegpt.barn_sites s where s.id = (r ->> 'site_id')::uuid and s.barn_id is not distinct from v_barn) then
    raise exception 'HG_SITE: that location is not at this barn' using errcode = '22023';
  end if;
  if r ->> 'place_id' is not null and (v_all or r ->> 'place_id' is distinct from was ->> 'place_id') and not exists (select 1 from horsegpt.barn_places p where p.id = (r ->> 'place_id')::uuid and p.barn_id is not distinct from v_barn) then
    raise exception 'HG_PLACE: that place is not at this barn' using errcode = '22023';
  end if;
  if r ->> 'equipment_id' is not null and (v_all or r ->> 'equipment_id' is distinct from was ->> 'equipment_id') and not exists (select 1 from horsegpt.equipment e where e.id = (r ->> 'equipment_id')::uuid and e.barn_id is not distinct from v_barn) then
    raise exception 'HG_TOOL: that equipment is not at this barn' using errcode = '22023';
  end if;
  foreach k in array array['stock_item_id', 'item_id'] loop
    if r ->> k is not null and (v_all or r ->> k is distinct from was ->> k) and not exists (select 1 from horsegpt.inventory_items i where i.id = (r ->> k)::uuid and i.barn_id is not distinct from v_barn) then
      raise exception 'HG_STOCK: that item is not in this barn''s stock' using errcode = '22023';
    end if;
  end loop;
  if tg_table_name <> 'barn_cameras' then
    foreach k in array array['animal_id', 'animal_a', 'animal_b'] loop
      if r ->> k is not null and (tg_op = 'INSERT' or r ->> k is distinct from to_jsonb(old) ->> k) and not horsegpt.animal_in_barn((r ->> k)::uuid, v_barn) then
        raise exception 'HG_NOT_AT_BARN: add the horse to the barn first' using errcode = '22023';
      end if;
    end loop;
    foreach k in array array['user_id', 'client_user_id', 'to_user'] loop
      if r ->> k is not null and (tg_op = 'INSERT' or r ->> k is distinct from to_jsonb(old) ->> k) and not horsegpt._barn_access((r ->> k)::uuid, v_barn, 'any') then
        raise exception 'HG_NOT_ON_TEAM: pick somebody on this barn' using errcode = '22023';
      end if;
    end loop;
  end if;
  return new;
end $$;
-- Lines and ticks belong to a parent of the same barn, and a child row names the barn it was made for.
create or replace function horsegpt.check_barn_parent() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_barn uuid;
begin
  if tg_op = 'UPDATE' and new.barn_id is not distinct from old.barn_id
     and coalesce(to_jsonb(new) -> 'job_id', to_jsonb(new) -> 'group_id', to_jsonb(new) -> 'order_id', to_jsonb(new) -> 'event_id')
       = coalesce(to_jsonb(old) -> 'job_id', to_jsonb(old) -> 'group_id', to_jsonb(old) -> 'order_id', to_jsonb(old) -> 'event_id') then return new; end if;
  if tg_table_name = 'barn_job_ticks' then select j.barn_id into v_barn from horsegpt.barn_horse_jobs j where j.id = new.job_id;
  elsif tg_table_name = 'turnout_ticks' then select g.barn_id into v_barn from horsegpt.turnout_groups g where g.id = new.group_id;
  elsif tg_table_name = 'stock_order_lines' then select s.barn_id into v_barn from horsegpt.stock_orders s where s.id = new.order_id;
  else select e.barn_id into v_barn from horsegpt.calendar_events e where e.id = new.event_id;
  end if;
  if v_barn is distinct from new.barn_id then raise exception 'HG_BARN: that belongs to another barn' using errcode = '22023'; end if;
  return new;
end $$;
-- Every change to what is on hand is written down, whoever made it and from whichever screen.
create or replace function horsegpt.stock_move_note() returns trigger
language plpgsql security definer set search_path to '' as $$
declare v_was numeric := case when tg_op = 'INSERT' then 0 else old.on_hand end; v_why text := coalesce(nullif(current_setting('horsegpt.stock_why', true), ''), 'count');
begin
  if new.barn_id is not null and new.on_hand is distinct from v_was then
    insert into horsegpt.stock_moves (barn_id, item_id, change, left_after, why, note, created_by)
    values (new.barn_id, new.id, new.on_hand - v_was, new.on_hand, v_why, nullif(left(coalesce(current_setting('horsegpt.stock_note', true), ''), 300), ''), (select auth.uid()));
  end if;
  return null;
end $$;
-- Who is billed for a chore, and how much, is set only by somebody with money access, so a finished chore never bills any other price.
-- It runs as the person saving. The barn's own functions check money access themselves before they set a price.
create or replace function horsegpt.guard_chore_price() returns trigger
language plpgsql set search_path to '' as $$
declare v_was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else to_jsonb(old) end; v_now jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else to_jsonb(new) end;
begin
  if current_user in ('authenticated', 'anon')
     and (v_was ->> 'charge_cents' is distinct from v_now ->> 'charge_cents' or v_was ->> 'client_user_id' is distinct from v_now ->> 'client_user_id'
          or (v_was ->> 'charge_cents' is not null and v_was ->> 'event_id' is distinct from v_now ->> 'event_id'))
     and not horsegpt.barn_can(coalesce(v_was ->> 'barn_id', v_now ->> 'barn_id')::uuid, 'money') then
    raise exception 'HG_NOT_ALLOWED: a price needs money access' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
revoke all on function horsegpt.check_barn_parts(), horsegpt.check_barn_parent(), horsegpt.stock_move_note(), horsegpt.guard_chore_price() from public, anon, authenticated;
create trigger inventory_items_moves after insert or update of on_hand on horsegpt.inventory_items for each row execute function horsegpt.stock_move_note();
create trigger barn_places_parts before insert or update of site_id, barn_id on horsegpt.barn_places for each row execute function horsegpt.check_barn_parts();
create trigger inventory_items_parts before insert or update of site_id on horsegpt.inventory_items for each row when (new.site_id is not null) execute function horsegpt.check_barn_parts();
create trigger equipment_parts before insert or update of site_id on horsegpt.equipment for each row when (new.site_id is not null) execute function horsegpt.check_barn_parts();
create trigger checklists_parts before insert or update of place_id on horsegpt.checklists for each row when (new.place_id is not null) execute function horsegpt.check_barn_parts();
create trigger barn_cameras_parts before insert or update of place_id on horsegpt.barn_cameras for each row when (new.place_id is not null) execute function horsegpt.check_barn_parts();
create trigger barn_sites_touch before update on horsegpt.barn_sites for each row execute function horsegpt.touch_updated_at();
create trigger barn_sites_keep_created_by before update on horsegpt.barn_sites for each row execute function horsegpt.keep_created_by();
create trigger barn_member_cards_parts before insert or update on horsegpt.barn_member_cards for each row execute function horsegpt.check_barn_parts();
create trigger barn_member_cards_touch before update on horsegpt.barn_member_cards for each row execute function horsegpt.touch_updated_at();
create trigger barn_member_cards_keep_created_by before update on horsegpt.barn_member_cards for each row execute function horsegpt.keep_created_by();
create trigger barn_rules_parts before insert or update on horsegpt.barn_rules for each row execute function horsegpt.check_barn_parts();
create trigger barn_rules_touch before update on horsegpt.barn_rules for each row execute function horsegpt.touch_updated_at();
create trigger barn_rules_keep_created_by before update on horsegpt.barn_rules for each row execute function horsegpt.keep_created_by();
create trigger barn_pins_parts before insert or update on horsegpt.barn_pins for each row execute function horsegpt.check_barn_parts();
create trigger barn_pins_touch before update on horsegpt.barn_pins for each row execute function horsegpt.touch_updated_at();
create trigger barn_pins_keep_created_by before update on horsegpt.barn_pins for each row execute function horsegpt.keep_created_by();
create trigger barn_files_parts before insert or update on horsegpt.barn_files for each row execute function horsegpt.check_barn_parts();
create trigger barn_files_touch before update on horsegpt.barn_files for each row execute function horsegpt.touch_updated_at();
create trigger barn_files_keep_created_by before update on horsegpt.barn_files for each row execute function horsegpt.keep_created_by();
create trigger barn_horse_cards_parts before insert or update on horsegpt.barn_horse_cards for each row execute function horsegpt.check_barn_parts();
create trigger barn_horse_cards_touch before update on horsegpt.barn_horse_cards for each row execute function horsegpt.touch_updated_at();
create trigger barn_horse_cards_keep_created_by before update on horsegpt.barn_horse_cards for each row execute function horsegpt.keep_created_by();
create trigger barn_horse_jobs_parts before insert or update on horsegpt.barn_horse_jobs for each row execute function horsegpt.check_barn_parts();
create trigger barn_horse_jobs_touch before update on horsegpt.barn_horse_jobs for each row execute function horsegpt.touch_updated_at();
create trigger barn_horse_jobs_keep_created_by before update on horsegpt.barn_horse_jobs for each row execute function horsegpt.keep_created_by();
create trigger barn_job_ticks_parts before insert or update on horsegpt.barn_job_ticks for each row execute function horsegpt.check_barn_parts();
create trigger barn_job_ticks_parent before insert or update on horsegpt.barn_job_ticks for each row execute function horsegpt.check_barn_parent();
create trigger barn_job_ticks_touch before update on horsegpt.barn_job_ticks for each row execute function horsegpt.touch_updated_at();
create trigger barn_job_ticks_keep_created_by before update on horsegpt.barn_job_ticks for each row execute function horsegpt.keep_created_by();
create trigger barn_keep_apart_parts before insert or update on horsegpt.barn_keep_apart for each row execute function horsegpt.check_barn_parts();
create trigger barn_keep_apart_touch before update on horsegpt.barn_keep_apart for each row execute function horsegpt.touch_updated_at();
create trigger barn_keep_apart_keep_created_by before update on horsegpt.barn_keep_apart for each row execute function horsegpt.keep_created_by();
create trigger turnout_ticks_parts before insert or update on horsegpt.turnout_ticks for each row execute function horsegpt.check_barn_parts();
create trigger turnout_ticks_parent before insert or update on horsegpt.turnout_ticks for each row execute function horsegpt.check_barn_parent();
create trigger turnout_ticks_touch before update on horsegpt.turnout_ticks for each row execute function horsegpt.touch_updated_at();
create trigger turnout_ticks_keep_created_by before update on horsegpt.turnout_ticks for each row execute function horsegpt.keep_created_by();
create trigger chore_details_parts before insert or update on horsegpt.chore_details for each row execute function horsegpt.check_barn_parts();
create trigger chore_details_parent before insert or update on horsegpt.chore_details for each row execute function horsegpt.check_barn_parent();
create trigger chore_details_price before insert or update or delete on horsegpt.chore_details for each row execute function horsegpt.guard_chore_price();
create trigger chore_details_touch before update on horsegpt.chore_details for each row execute function horsegpt.touch_updated_at();
create trigger chore_details_keep_created_by before update on horsegpt.chore_details for each row execute function horsegpt.keep_created_by();
create trigger chore_reports_parts before insert or update on horsegpt.chore_reports for each row execute function horsegpt.check_barn_parts();
create trigger chore_reports_parent before insert or update on horsegpt.chore_reports for each row execute function horsegpt.check_barn_parent();
create trigger chore_reports_touch before update on horsegpt.chore_reports for each row execute function horsegpt.touch_updated_at();
create trigger chore_reports_keep_created_by before update on horsegpt.chore_reports for each row execute function horsegpt.keep_created_by();
create trigger shift_templates_parts before insert or update on horsegpt.shift_templates for each row execute function horsegpt.check_barn_parts();
create trigger shift_templates_touch before update on horsegpt.shift_templates for each row execute function horsegpt.touch_updated_at();
create trigger shift_templates_keep_created_by before update on horsegpt.shift_templates for each row execute function horsegpt.keep_created_by();
create trigger shift_swaps_parts before insert or update on horsegpt.shift_swaps for each row execute function horsegpt.check_barn_parts();
create trigger shift_swaps_parent before insert or update on horsegpt.shift_swaps for each row execute function horsegpt.check_barn_parent();
create trigger shift_swaps_touch before update on horsegpt.shift_swaps for each row execute function horsegpt.touch_updated_at();
create trigger shift_swaps_keep_created_by before update on horsegpt.shift_swaps for each row execute function horsegpt.keep_created_by();
create trigger stock_moves_parts before insert or update on horsegpt.stock_moves for each row execute function horsegpt.check_barn_parts();
create trigger stock_moves_touch before update on horsegpt.stock_moves for each row execute function horsegpt.touch_updated_at();
create trigger stock_moves_keep_created_by before update on horsegpt.stock_moves for each row execute function horsegpt.keep_created_by();
create trigger stock_orders_parts before insert or update on horsegpt.stock_orders for each row execute function horsegpt.check_barn_parts();
create trigger stock_orders_touch before update on horsegpt.stock_orders for each row execute function horsegpt.touch_updated_at();
create trigger stock_orders_keep_created_by before update on horsegpt.stock_orders for each row execute function horsegpt.keep_created_by();
create trigger stock_order_lines_parts before insert or update on horsegpt.stock_order_lines for each row execute function horsegpt.check_barn_parts();
create trigger stock_order_lines_parent before insert or update on horsegpt.stock_order_lines for each row execute function horsegpt.check_barn_parent();
create trigger stock_order_lines_touch before update on horsegpt.stock_order_lines for each row execute function horsegpt.touch_updated_at();
create trigger stock_order_lines_keep_created_by before update on horsegpt.stock_order_lines for each row execute function horsegpt.keep_created_by();
create trigger barn_repairs_parts before insert or update on horsegpt.barn_repairs for each row execute function horsegpt.check_barn_parts();
create trigger barn_repairs_touch before update on horsegpt.barn_repairs for each row execute function horsegpt.touch_updated_at();
create trigger barn_repairs_keep_created_by before update on horsegpt.barn_repairs for each row execute function horsegpt.keep_created_by();
create trigger field_jobs_parts before insert or update on horsegpt.field_jobs for each row execute function horsegpt.check_barn_parts();
create trigger field_jobs_touch before update on horsegpt.field_jobs for each row execute function horsegpt.touch_updated_at();
create trigger field_jobs_keep_created_by before update on horsegpt.field_jobs for each row execute function horsegpt.keep_created_by();
create trigger boarder_requests_parts before insert or update on horsegpt.boarder_requests for each row execute function horsegpt.check_barn_parts();
create trigger boarder_requests_touch before update on horsegpt.boarder_requests for each row execute function horsegpt.touch_updated_at();
create trigger boarder_requests_keep_created_by before update on horsegpt.boarder_requests for each row execute function horsegpt.keep_created_by();
create trigger barn_charges_parts before insert or update on horsegpt.barn_charges for each row execute function horsegpt.check_barn_parts();
create trigger barn_charges_touch before update on horsegpt.barn_charges for each row execute function horsegpt.touch_updated_at();
create trigger barn_charges_keep_created_by before update on horsegpt.barn_charges for each row execute function horsegpt.keep_created_by();
create trigger area_bookings_parts before insert or update on horsegpt.area_bookings for each row execute function horsegpt.check_barn_parts();
create trigger area_bookings_touch before update on horsegpt.area_bookings for each row execute function horsegpt.touch_updated_at();
create trigger area_bookings_keep_created_by before update on horsegpt.area_bookings for each row execute function horsegpt.keep_created_by();
create trigger barn_links_touch before update on horsegpt.barn_links for each row execute function horsegpt.touch_updated_at();
create trigger barn_links_keep_created_by before update on horsegpt.barn_links for each row execute function horsegpt.keep_created_by();
create trigger barn_screens_touch before update on horsegpt.barn_screens for each row execute function horsegpt.touch_updated_at();
comment on table horsegpt.barn_sites is 'The locations of one barn: the home place, a second town, hay ground. Areas, stock and equipment belong to one.';
comment on table horsegpt.barn_member_cards is 'A team member''s job title and the locations they work at. What they may do stays in barn_members.';
comment on table horsegpt.barn_rules is 'What one barn set for itself: the clock-in circle, overtime line, billing day and house rules. Empty means the Admin setting.';
comment on table horsegpt.barn_pins is 'Where the water shut-off, breaker, gates and first-aid kit are.';
comment on table horsegpt.barn_files is 'Photos, blueprints and papers of a building or area.';
comment on table horsegpt.barn_horse_cards is 'What the barn needs to know about a horse at a glance: what it wears out, how to handle it, today''s note.';
comment on table horsegpt.barn_horse_jobs is 'Who does what for each horse, on which days: rides, stalls, turnout, blankets.';
comment on table horsegpt.barn_job_ticks is 'A job on a horse that was done on a day, by whom.';
comment on table horsegpt.barn_keep_apart is 'Two horses that must not go out together.';
comment on table horsegpt.turnout_ticks is 'When a turnout group went out and came back in on a day, or why it stayed in.';
comment on table horsegpt.chore_details is 'More about a chore on the calendar: where, how many stalls, photo needed, for kids, and whether a boarder is billed.';
comment on table horsegpt.chore_reports is 'What somebody reported on a chore: started, done, how many, and the photo.';
comment on table horsegpt.shift_templates is 'A shift a barn uses every week, to fill a week in one tap.';
comment on table horsegpt.shift_swaps is 'A worker asking somebody to take a shift, and the manager''s answer.';
comment on table horsegpt.stock_moves is 'Every change to how much of something is on hand, and who changed it.';
comment on table horsegpt.stock_orders is 'A list of what to buy, sent to a supplier and then received into stock.';
comment on table horsegpt.stock_order_lines is 'One thing on an order list.';
comment on table horsegpt.barn_repairs is 'Something that needs fixing or looking after: where, how bad, who is on it and what it cost.';
comment on table horsegpt.field_jobs is 'Work on a hay field or pasture: water turns, cutting, baling, hauling.';
comment on table horsegpt.boarder_requests is 'A boarder asking the barn for an extra service, and the barn''s answer.';
comment on table horsegpt.barn_charges is 'Extra services a boarder will be billed for. They go onto the next invoice.';
comment on table horsegpt.area_bookings is 'Who has the arena, round pen or wash rack, and when.';
comment on table horsegpt.barn_links is 'A ranch linked under a main ranch. Each keeps its own owner; both teams see the other''s areas once both said yes.';
comment on table horsegpt.barn_screens is 'A barn TV that was paired with a code. Only a fingerprint of its secret is kept.';
comment on table horsegpt.barn_pin_codes is 'A gate or lock code. Nobody reads this table; barn_code_show gives one code to a team member and writes down who looked.';
comment on table horsegpt.barn_code_looks is 'Who looked at a gate or lock code, and when.';
comment on table horsegpt.barn_staff_pins is 'A worker''s PIN for the shared tablet, kept only as a fingerprint. Nobody reads this table.';
comment on table horsegpt.barn_kiosk_misses is 'Wrong PINs on a shared tablet, and each try at setting a PIN with who tried, so both can pause after too many. Nobody reads this table.';
comment on table horsegpt.barn_announcement_reads is 'Who has read a barn announcement. The sender sees the list.';
comment on table horsegpt.pinned_farms is 'Ranches a member keeps at the top of the barn screen.';
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('barn_sites', 'id', '{id}', 'place_venue', 'barn_site', null, null, 'created_by', 'belongs_to', true, true, 'The locations of one barn: the home place, a second town, hay ground, made a node when first looked up'),
  ('barn_member_cards', 'id', '{id}', 'team_role', 'barn_member_card', null, null, 'created_by', 'belongs_to', true, true, 'A team member''s job title and the locations they work at, made a node when first looked up'),
  ('barn_rules', 'id', '{id}', 'place_venue', 'barn_rule', null, null, 'created_by', 'belongs_to', true, true, 'What one barn set for itself: the clock-in circle, overtime line, billing day and house rules, made a node when first looked up'),
  ('barn_pins', 'id', '{id}', 'place_venue', 'barn_pin', null, null, 'created_by', 'belongs_to', true, true, 'Where the water shut-off, breaker, gates and first-aid kit are, made a node when first looked up'),
  ('barn_files', 'id', '{id}', 'place_venue', 'barn_file', null, null, 'created_by', 'belongs_to', true, true, 'Photos, blueprints and papers of a building or area, made a node when first looked up'),
  ('barn_horse_cards', 'id', '{id}', 'animal', 'barn_horse_card', null, null, 'created_by', 'belongs_to', true, true, 'What the barn needs to know about a horse at a glance: what it wears out, how to handle it, today''s note, made a node when first looked up'),
  ('barn_horse_jobs', 'id', '{id}', 'task_schedule_trip', 'barn_horse_job', null, null, 'created_by', 'belongs_to', true, true, 'Who does what for each horse, on which days: rides, stalls, turnout, blankets, made a node when first looked up'),
  ('barn_job_ticks', 'id', '{id}', 'task_schedule_trip', 'barn_job_tick', null, null, 'created_by', 'belongs_to', true, true, 'A job on a horse that was done on a day, by whom, made a node when first looked up'),
  ('barn_keep_apart', 'id', '{id}', 'animal', 'barn_keep_apart', null, null, 'created_by', 'belongs_to', true, true, 'Two horses that must not go out together, made a node when first looked up'),
  ('turnout_ticks', 'id', '{id}', 'task_schedule_trip', 'turnout_tick', null, null, 'created_by', 'belongs_to', true, true, 'When a turnout group went out and came back in on a day, or why it stayed in, made a node when first looked up'),
  ('chore_details', 'id', '{id}', 'task_schedule_trip', 'chore_detail', null, null, 'created_by', 'belongs_to', true, true, 'More about a chore on the calendar: where, how many stalls, photo needed, for kids, and whether a boarder is billed, made a node when first looked up'),
  ('chore_reports', 'id', '{id}', 'task_schedule_trip', 'chore_report', null, null, 'created_by', 'belongs_to', true, true, 'What somebody reported on a chore: started, done, how many, and the photo, made a node when first looked up'),
  ('shift_templates', 'id', '{id}', 'task_schedule_trip', 'shift_template', null, null, 'created_by', 'belongs_to', true, true, 'A shift a barn uses every week, to fill a week in one tap, made a node when first looked up'),
  ('shift_swaps', 'id', '{id}', 'task_schedule_trip', 'shift_swap', null, null, 'created_by', 'belongs_to', true, true, 'A worker asking somebody to take a shift, and the manager''s answer, made a node when first looked up'),
  ('stock_moves', 'id', '{id}', 'equipment_vehicle', 'stock_move', null, null, 'created_by', 'belongs_to', true, true, 'Every change to how much of something is on hand, and who changed it, made a node when first looked up'),
  ('stock_orders', 'id', '{id}', 'task_schedule_trip', 'stock_order', null, null, 'created_by', 'belongs_to', true, true, 'A list of what to buy, sent to a supplier and then received into stock, made a node when first looked up'),
  ('stock_order_lines', 'id', '{id}', 'task_schedule_trip', 'stock_order_line', null, null, 'created_by', 'belongs_to', true, true, 'One thing on an order list, made a node when first looked up'),
  ('barn_repairs', 'id', '{id}', 'task_schedule_trip', 'barn_repair', null, null, 'created_by', 'belongs_to', true, true, 'Something that needs fixing or looking after: where, how bad, who is on it and what it cost, made a node when first looked up'),
  ('field_jobs', 'id', '{id}', 'task_schedule_trip', 'field_job', null, null, 'created_by', 'belongs_to', true, true, 'Work on a hay field or pasture: water turns, cutting, baling, hauling, made a node when first looked up'),
  ('boarder_requests', 'id', '{id}', 'task_schedule_trip', 'boarder_request', null, null, 'created_by', 'belongs_to', true, true, 'A boarder asking the barn for an extra service, and the barn''s answer, made a node when first looked up'),
  ('barn_charges', 'id', '{id}', 'task_schedule_trip', 'barn_charge', null, null, 'created_by', 'belongs_to', true, true, 'Extra services a boarder will be billed for, made a node when first looked up'),
  ('area_bookings', 'id', '{id}', 'task_schedule_trip', 'area_booking', null, null, 'created_by', 'belongs_to', true, true, 'Who has the arena, round pen or wash rack, and when, made a node when first looked up'),
  ('barn_links', 'id', '{id}', 'place_venue', 'barn_link', null, null, 'created_by', 'belongs_to', true, true, 'A ranch linked under a main ranch, made a node when first looked up'),
  ('barn_screens', 'id', '{id}', 'equipment_vehicle', 'barn_screen', null, null, 'created_by', 'belongs_to', true, true, 'A barn TV that was paired with a code, made a node when first looked up'),
  ('barn_pin_codes', 'id', '{id}', 'place_venue', 'barn_pin_code', null, null, null, 'belongs_to', true, true, 'A gate or lock code, made a node when first looked up'),
  ('barn_code_looks', 'id', '{id}', 'place_venue', 'barn_code_look', null, null, 'user_id', 'belongs_to', true, true, 'Who looked at a gate or lock code, and when, made a node when first looked up'),
  ('barn_staff_pins', 'id', '{id}', 'team_role', 'barn_staff_pin', null, null, 'user_id', 'belongs_to', true, true, 'A worker''s PIN for the shared tablet, kept only as a fingerprint, made a node when first looked up'),
  ('barn_kiosk_misses', 'id', '{id}', 'team_role', 'barn_kiosk_misse', null, null, null, 'belongs_to', true, true, 'Wrong PINs on a shared tablet, so it can pause after too many, made a node when first looked up'),
  ('barn_announcement_reads', 'id', '{id}', 'post_media_content', 'barn_announcement_read', null, null, 'user_id', 'belongs_to', true, true, 'Who has read a barn announcement, made a node when first looked up'),
  ('pinned_farms', 'id', '{id}', 'place_venue', 'pinned_farm', null, null, 'user_id', 'belongs_to', true, true, 'Ranches a member keeps at the top of the barn screen, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger barn_sites_node after delete on horsegpt.barn_sites for each row execute function core.sync_node_trigger();
create trigger barn_member_cards_node after delete on horsegpt.barn_member_cards for each row execute function core.sync_node_trigger();
create trigger barn_rules_node after delete on horsegpt.barn_rules for each row execute function core.sync_node_trigger();
create trigger barn_pins_node after delete on horsegpt.barn_pins for each row execute function core.sync_node_trigger();
create trigger barn_files_node after delete on horsegpt.barn_files for each row execute function core.sync_node_trigger();
create trigger barn_horse_cards_node after delete on horsegpt.barn_horse_cards for each row execute function core.sync_node_trigger();
create trigger barn_horse_jobs_node after delete on horsegpt.barn_horse_jobs for each row execute function core.sync_node_trigger();
create trigger barn_job_ticks_node after delete on horsegpt.barn_job_ticks for each row execute function core.sync_node_trigger();
create trigger barn_keep_apart_node after delete on horsegpt.barn_keep_apart for each row execute function core.sync_node_trigger();
create trigger turnout_ticks_node after delete on horsegpt.turnout_ticks for each row execute function core.sync_node_trigger();
create trigger chore_details_node after delete on horsegpt.chore_details for each row execute function core.sync_node_trigger();
create trigger chore_reports_node after delete on horsegpt.chore_reports for each row execute function core.sync_node_trigger();
create trigger shift_templates_node after delete on horsegpt.shift_templates for each row execute function core.sync_node_trigger();
create trigger shift_swaps_node after delete on horsegpt.shift_swaps for each row execute function core.sync_node_trigger();
create trigger stock_moves_node after delete on horsegpt.stock_moves for each row execute function core.sync_node_trigger();
create trigger stock_orders_node after delete on horsegpt.stock_orders for each row execute function core.sync_node_trigger();
create trigger stock_order_lines_node after delete on horsegpt.stock_order_lines for each row execute function core.sync_node_trigger();
create trigger barn_repairs_node after delete on horsegpt.barn_repairs for each row execute function core.sync_node_trigger();
create trigger field_jobs_node after delete on horsegpt.field_jobs for each row execute function core.sync_node_trigger();
create trigger boarder_requests_node after delete on horsegpt.boarder_requests for each row execute function core.sync_node_trigger();
create trigger barn_charges_node after delete on horsegpt.barn_charges for each row execute function core.sync_node_trigger();
create trigger area_bookings_node after delete on horsegpt.area_bookings for each row execute function core.sync_node_trigger();
create trigger barn_links_node after delete on horsegpt.barn_links for each row execute function core.sync_node_trigger();
create trigger barn_screens_node after delete on horsegpt.barn_screens for each row execute function core.sync_node_trigger();
create trigger barn_pin_codes_node after delete on horsegpt.barn_pin_codes for each row execute function core.sync_node_trigger();
create trigger barn_code_looks_node after delete on horsegpt.barn_code_looks for each row execute function core.sync_node_trigger();
create trigger barn_staff_pins_node after delete on horsegpt.barn_staff_pins for each row execute function core.sync_node_trigger();
create trigger barn_kiosk_misses_node after delete on horsegpt.barn_kiosk_misses for each row execute function core.sync_node_trigger();
create trigger barn_announcement_reads_node after delete on horsegpt.barn_announcement_reads for each row execute function core.sync_node_trigger();
create trigger pinned_farms_node after delete on horsegpt.pinned_farms for each row execute function core.sync_node_trigger();

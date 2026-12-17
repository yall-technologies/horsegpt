-- ===========================================================================
-- HorseGPT: event visits, event video, timing-file publish, online auctions (2026-12-16, group c)
-- Sits on top of 20261216120000_horsegpt_horses_results.sql (events, classes, result_uploads) and
-- 20261216140000_horsegpt_profiles_social.sql (notify, notifications).
-- Schema horsegpt only. Nothing is readable or callable by signed-out visitors.
--
-- WHAT THIS ADDS (plain English)
--   * Spectator tickets: ticket types per event (link to the producer's own ticket seller, pay at the gate, free,
--     or card checkout in Stripe TEST mode handled by the server). Visit info (parking, food, gates, getting there,
--     access). A venue map: the image is events.venue_map_path (existing column) in the new private "event-media"
--     bucket, plus labelled pins (rings, stalls, parking, food, restrooms, first aid...). Members can save events.
--   * Event video: live stream and replay links per event, optionally per class or day. "Live now" across events.
--   * Timing files: rows go through the existing results path (result_uploads + result_upload_rows +
--     upload_ready/_publish_upload). timing_upload_publish lets the person running the event confirm the file
--     themselves (they are the producer side) and publish it.
--   * Online auctions: lots (a horse or an item) with photos, reserve, start/end, bid step and soft close; bids go
--     only through auction_place_bid, which checks every rule in the database (the app can't cheat), tells the
--     outbid member in notifications, and pushes the end out on late bids. When bidding ends, auction_close names
--     the winner (reserve met) and shows winner and seller each other's member page. No payment is taken here.
--
-- CHANGES TO EXISTING OBJECTS: none (new tables, functions, one bucket, one pg_cron job if pg_cron is installed).
--
-- UNDO (run as the database owner)
--   do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then
--     perform cron.unschedule('horsegpt-auction-close'); end if; exception when others then null; end $$;
--   drop policy if exists horsegpt_event_media_insert on storage.objects;
--   drop policy if exists horsegpt_event_media_select on storage.objects;
--   drop policy if exists horsegpt_event_media_delete on storage.objects;
--   delete from storage.objects where bucket_id = 'event-media';
--   delete from storage.buckets where id = 'event-media';
--   drop table if exists horsegpt.event_auction_bids, horsegpt.event_auction_lots, horsegpt.event_streams, horsegpt.event_saves,
--     horsegpt.venue_map_pins, horsegpt.event_visit_info, horsegpt.event_ticket_types cascade;
--   drop function if exists horsegpt.guard_auction_lots(), horsegpt.guard_venue_pins(), horsegpt.auction_place_bid(uuid, bigint),
--     horsegpt.auction_close(uuid), horsegpt.auction_close_due(), horsegpt.auction_contact(uuid),
--     horsegpt.auction_bid_history(uuid), horsegpt.timing_upload_publish(uuid, text), horsegpt.can_see_lot(uuid);
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Tickets and visit info
-- ---------------------------------------------------------------------------
create table horsegpt.event_ticket_types (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  price_cents int check (price_cents is null or price_cents between 0 and 1000000),
  sale text not null default 'link' check (sale in ('link', 'stripe', 'gate', 'free')),
  buy_url text check (buy_url is null or (buy_url ~ '^https://[^ ]+$' and char_length(buy_url) <= 500)),
  note text check (note is null or char_length(note) <= 300),
  sort int not null default 100,
  created_at timestamptz not null default now(),
  constraint event_ticket_types_link check (sale <> 'link' or buy_url is not null),
  constraint event_ticket_types_price check (sale = 'free' or price_cents is not null),
  constraint event_ticket_types_card_min check (sale <> 'stripe' or price_cents >= 50)
);
create index event_ticket_types_event_idx on horsegpt.event_ticket_types (event_id, sort);

create table horsegpt.event_visit_info (
  event_id uuid primary key references horsegpt.events (id) on delete cascade,
  parking text check (parking is null or char_length(parking) <= 1000),
  food text check (food is null or char_length(food) <= 1000),
  gates text check (gates is null or char_length(gates) <= 500),
  getting_there text check (getting_there is null or char_length(getting_there) <= 1000),
  accessibility text check (accessibility is null or char_length(accessibility) <= 1000),
  updated_at timestamptz not null default now()
);
create trigger event_visit_info_touch before update on horsegpt.event_visit_info
  for each row execute function horsegpt.touch_updated_at();

-- Pins on the venue map image (events.venue_map_path). x and y are percent of the image, so they fit any screen.
create table horsegpt.venue_map_pins (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  kind text not null check (kind in ('ring', 'warmup', 'stalls', 'parking', 'trailer', 'food', 'restrooms', 'first_aid',
    'office', 'entrance', 'seating', 'other')),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  x numeric(5,2) not null check (x between 0 and 100),
  y numeric(5,2) not null check (y between 0 and 100),
  created_at timestamptz not null default now()
);
create index venue_map_pins_event_idx on horsegpt.venue_map_pins (event_id);

create or replace function horsegpt.guard_venue_pins()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.venue_map_pins p where p.event_id = new.event_id) >= 80 then
    raise exception 'HG_TOO_MANY: 80 pins per map' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger venue_map_pins_guard before insert on horsegpt.venue_map_pins
  for each row execute function horsegpt.guard_venue_pins();

create table horsegpt.event_saves (
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_saves_user_idx on horsegpt.event_saves (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. Event video (links only: we never host or restream video)
-- ---------------------------------------------------------------------------
create table horsegpt.event_streams (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  class_id uuid references horsegpt.classes (id) on delete set null,
  day date,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'live' check (kind in ('live', 'replay')),
  url text not null check (url ~ '^https://[^ ]+$' and char_length(url) <= 500),
  starts_at timestamptz,
  ends_at timestamptz,
  is_live boolean not null default false,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint event_streams_times check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint event_streams_replay_not_live check (kind = 'live' or not is_live)
);
create index event_streams_event_idx on horsegpt.event_streams (event_id, starts_at);
create index event_streams_class_idx on horsegpt.event_streams (class_id);
create index event_streams_live_idx on horsegpt.event_streams (starts_at) where kind = 'live';
create index event_streams_created_by_idx on horsegpt.event_streams (created_by);
create trigger event_streams_touch before update on horsegpt.event_streams
  for each row execute function horsegpt.touch_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Online auctions
-- ---------------------------------------------------------------------------
create table horsegpt.event_auction_lots (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'horse' check (kind in ('horse', 'item')),
  title text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 4000),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  event_id uuid references horsegpt.events (id) on delete set null,
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 8),
  location text check (location is null or char_length(location) <= 120),
  starting_cents bigint not null check (starting_cents between 100 and 1000000000),
  increment_cents bigint not null check (increment_cents between 100 and 100000000),
  reserve_cents bigint check (reserve_cents is null or reserve_cents between 100 and 1000000000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  original_ends_at timestamptz not null,
  soft_close_minutes int not null default 2 check (soft_close_minutes between 0 and 30),
  extend_minutes int not null default 2 check (extend_minutes between 1 and 30),
  status text not null default 'active' check (status in ('active', 'cancelled', 'closed')),
  high_bid_cents bigint,
  high_bidder_id uuid references auth.users (id) on delete set null,
  bid_count int not null default 0,
  result text check (result is null or result in ('sold', 'no_sale', 'no_bids')),
  winner_id uuid references auth.users (id) on delete set null,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint auction_lots_times check (ends_at > starts_at),
  constraint auction_lots_reserve check (reserve_cents is null or reserve_cents >= starting_cents)
);
create index event_auction_lots_seller_idx on horsegpt.event_auction_lots (seller_id);
create index event_auction_lots_open_idx on horsegpt.event_auction_lots (ends_at) where status = 'active';
create index event_auction_lots_animal_idx on horsegpt.event_auction_lots (animal_id);
create index event_auction_lots_event_idx on horsegpt.event_auction_lots (event_id);
create index event_auction_lots_high_idx on horsegpt.event_auction_lots (high_bidder_id);
create index event_auction_lots_winner_idx on horsegpt.event_auction_lots (winner_id);
create trigger auction_lots_touch before update on horsegpt.event_auction_lots
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.event_auction_bids (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references horsegpt.event_auction_lots (id) on delete cascade,
  bidder_id uuid not null references auth.users (id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  created_at timestamptz not null default now()
);
create index event_auction_bids_lot_idx on horsegpt.event_auction_bids (lot_id, created_at desc);
create index event_auction_bids_bidder_idx on horsegpt.event_auction_bids (bidder_id, created_at desc);

-- Sellers change their own lot, but bid fields, winner and closing move only through the functions below.
-- Once someone has bid, only the description, photos and location can change, and the lot can't be cancelled.
create or replace function horsegpt.guard_auction_lots()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_internal boolean := coalesce(current_setting('horsegpt.auction_internal', true), 'off') = 'on';
begin
  if tg_op = 'INSERT' then
    if not horsegpt.is_admin() and (select count(*) from horsegpt.event_auction_lots l
        where l.seller_id = new.seller_id and l.created_at > now() - interval '1 day') >= 10 then
      raise exception 'HG_RATE_LIMIT: 10 lots a day' using errcode = '54000';
    end if;
    if new.ends_at <= now() then raise exception 'HG_AUCTION_BAD_TIMES: the end time is in the past' using errcode = '22023'; end if;
    if new.ends_at - new.starts_at < interval '1 hour' or new.ends_at - new.starts_at > interval '30 days' then
      raise exception 'HG_AUCTION_BAD_TIMES: run bidding for 1 hour to 30 days' using errcode = '22023';
    end if;
    if exists (select 1 from unnest(new.photo_paths) p where p not like new.seller_id::text || '/%' or char_length(p) > 300) then
      raise exception 'HG_AUCTION_BAD_PHOTO: photos must be in your own folder' using errcode = '22023';
    end if;
    new.original_ends_at := new.ends_at;
    new.status := 'active';
    new.high_bid_cents := null; new.high_bidder_id := null; new.bid_count := 0;
    new.result := null; new.winner_id := null; new.closed_at := null;
    return new;
  end if;
  if v_internal then return new; end if;
  if new.seller_id is distinct from old.seller_id or new.high_bid_cents is distinct from old.high_bid_cents
     or new.high_bidder_id is distinct from old.high_bidder_id or new.bid_count is distinct from old.bid_count
     or new.result is distinct from old.result or new.winner_id is distinct from old.winner_id
     or new.closed_at is distinct from old.closed_at or new.original_ends_at is distinct from old.original_ends_at then
    raise exception 'That field cannot be changed' using errcode = '42501';
  end if;
  if old.status <> 'active' then raise exception 'HG_AUCTION_CLOSED: this lot is closed' using errcode = '22023'; end if;
  if new.status not in (old.status, 'cancelled') then raise exception 'That field cannot be changed' using errcode = '42501'; end if;
  if old.bid_count > 0 and (new.status = 'cancelled' or new.title is distinct from old.title
      or new.starting_cents is distinct from old.starting_cents or new.increment_cents is distinct from old.increment_cents
      or new.reserve_cents is distinct from old.reserve_cents or new.starts_at is distinct from old.starts_at
      or new.ends_at is distinct from old.ends_at or new.soft_close_minutes is distinct from old.soft_close_minutes
      or new.extend_minutes is distinct from old.extend_minutes or new.kind is distinct from old.kind
      or new.animal_id is distinct from old.animal_id) then
    raise exception 'HG_AUCTION_HAS_BIDS: after the first bid only the description, photos and place can change' using errcode = '22023';
  end if;
  if new.ends_at is distinct from old.ends_at then
    if new.ends_at <= now() or new.ends_at - new.starts_at < interval '1 hour' or new.ends_at - new.starts_at > interval '30 days' then
      raise exception 'HG_AUCTION_BAD_TIMES: run bidding for 1 hour to 30 days, ending in the future' using errcode = '22023';
    end if;
    new.original_ends_at := new.ends_at;
  end if;
  if exists (select 1 from unnest(new.photo_paths) p where p not like new.seller_id::text || '/%' or char_length(p) > 300) then
    raise exception 'HG_AUCTION_BAD_PHOTO: photos must be in your own folder' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger auction_lots_guard before insert or update on horsegpt.event_auction_lots
  for each row execute function horsegpt.guard_auction_lots();

-- Members see lots (not of people they blocked); the seller always sees their own.
create or replace function horsegpt.can_see_lot(p_lot uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.event_auction_lots l where l.id = p_lot
    and (l.seller_id = (select auth.uid()) or (horsegpt.is_member() and not horsegpt.blocked_by_me(l.seller_id))));
$$;

-- The one door for bids. Same checks, same order as lib/auction.ts checkBid.
create or replace function horsegpt.auction_place_bid(p_lot uuid, p_amount_cents bigint)
returns table (high_bid_cents bigint, ends_at timestamptz, extended boolean, bid_count int)
language plpgsql volatile security definer set search_path = '' as $$
declare l horsegpt.event_auction_lots%rowtype; v_uid uuid := (select auth.uid()); v_min bigint; v_end timestamptz; v_prev uuid;
begin
  if v_uid is null or not horsegpt.is_member() then raise exception 'HG_NOT_ALLOWED' using errcode = '42501'; end if;
  select * into l from horsegpt.event_auction_lots a where a.id = p_lot for update;
  if not found or horsegpt.blocked_by_me(l.seller_id) then raise exception 'HG_AUCTION_NOT_OPEN' using errcode = '22023'; end if;
  if p_amount_cents is null or p_amount_cents <= 0 then raise exception 'HG_AUCTION_BAD_AMOUNT' using errcode = '22023'; end if;
  if l.status <> 'active' or now() < l.starts_at or now() >= l.ends_at then raise exception 'HG_AUCTION_NOT_OPEN' using errcode = '22023'; end if;
  if l.seller_id = v_uid then raise exception 'HG_AUCTION_OWN_LOT' using errcode = '42501'; end if;
  if l.high_bidder_id = v_uid then raise exception 'HG_AUCTION_ALREADY_HIGH' using errcode = '22023'; end if;
  v_min := coalesce(l.high_bid_cents + l.increment_cents, l.starting_cents);
  if p_amount_cents < v_min then raise exception 'HG_AUCTION_TOO_LOW: %', v_min using errcode = '22023'; end if;
  if p_amount_cents > 1000000000 then raise exception 'HG_AUCTION_TOO_HIGH' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.event_auction_bids b where b.bidder_id = v_uid and b.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'HG_RATE_LIMIT' using errcode = '54000';
  end if;
  v_end := l.ends_at;
  if l.soft_close_minutes > 0 and l.ends_at - now() <= make_interval(mins => l.soft_close_minutes) then
    v_end := greatest(l.ends_at, least(now() + make_interval(mins => l.extend_minutes), l.original_ends_at + interval '24 hours'));
  end if;
  v_prev := l.high_bidder_id;
  insert into horsegpt.event_auction_bids (lot_id, bidder_id, amount_cents, created_at) values (p_lot, v_uid, p_amount_cents, clock_timestamp());
  perform set_config('horsegpt.auction_internal', 'on', true);
  update horsegpt.event_auction_lots a set high_bid_cents = p_amount_cents, high_bidder_id = v_uid, bid_count = a.bid_count + 1, ends_at = v_end
   where a.id = p_lot;
  perform set_config('horsegpt.auction_internal', 'off', true);
  if v_prev is not null then
    perform horsegpt.notify(v_prev, 'auctions', 'auction_outbid', left('You were outbid on ' || l.title, 200),
      'The high bid is now $' || trim(to_char(p_amount_cents / 100.0, 'FM999,999,990.00')) || '. Bid again before it ends.',
      '/auctions/' || p_lot, v_uid, 'auction_lot', p_lot);
  end if;
  return query select p_amount_cents, v_end, v_end > l.ends_at, l.bid_count + 1;
end $$;

-- Closes a lot whose time is up (anyone who can see it may ask; it is a no-op otherwise) and tells both sides.
create or replace function horsegpt.auction_close(p_lot uuid)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare l horsegpt.event_auction_lots%rowtype; v_result text;
begin
  select * into l from horsegpt.event_auction_lots a where a.id = p_lot for update;
  if not found then return null; end if;
  if (select auth.uid()) is not null and not horsegpt.can_see_lot(p_lot) then return null; end if;
  if l.status <> 'active' or now() < l.ends_at then return coalesce(l.result, l.status); end if;
  v_result := case when l.high_bidder_id is null then 'no_bids'
                   when l.reserve_cents is not null and l.high_bid_cents < l.reserve_cents then 'no_sale'
                   else 'sold' end;
  perform set_config('horsegpt.auction_internal', 'on', true);
  update horsegpt.event_auction_lots a set status = 'closed', closed_at = now(), result = v_result,
         winner_id = case when v_result = 'sold' then l.high_bidder_id end
   where a.id = p_lot;
  perform set_config('horsegpt.auction_internal', 'off', true);
  if v_result = 'sold' then
    perform horsegpt.notify(l.high_bidder_id, 'auctions', 'auction_won', left('You won ' || l.title, 200),
      'Open the lot to see the seller''s page and settle up with them. No payment was taken in HorseGPT.', '/auctions/' || p_lot,
      null, 'auction_lot', p_lot);
    perform horsegpt.notify(l.seller_id, 'auctions', 'auction_sold', left(l.title || ' sold', 200),
      'Open the lot to see the winner''s page and settle up with them. No payment was taken in HorseGPT.', '/auctions/' || p_lot,
      null, 'auction_lot', p_lot);
  else
    perform horsegpt.notify(l.seller_id, 'auctions', 'auction_ended', left('Bidding ended on ' || l.title, 200),
      case when v_result = 'no_bids' then 'No one bid.' else 'The reserve was not met, so it did not sell.' end, '/auctions/' || p_lot,
      null, 'auction_lot', p_lot);
  end if;
  return v_result;
end $$;

-- Run by pg_cron every minute (server only).
create or replace function horsegpt.auction_close_due()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select a.id from horsegpt.event_auction_lots a where a.status = 'active' and a.ends_at <= now() order by a.ends_at limit 500 loop
    perform horsegpt.auction_close(r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Winner and seller see each other's member number and name (to open the member page) once it sold.
create or replace function horsegpt.auction_contact(p_lot uuid)
returns table (role text, member_no bigint, name text)
language sql stable security definer set search_path = '' as $$
  select case when l.seller_id = (select auth.uid()) then 'winner' else 'seller' end,
         a.member_no::bigint, a.first_name || ' ' || left(a.last_name, 1) || '.'
  from horsegpt.event_auction_lots l
  join horsegpt.accounts a on a.user_id = case when l.seller_id = (select auth.uid()) then l.winner_id else l.seller_id end
  where l.id = p_lot and l.result = 'sold' and horsegpt.is_member()
    and (select auth.uid()) in (l.seller_id, l.winner_id);
$$;

-- Bid history without names: "Bidder 1", "Bidder 2" in order of each bidder's first bid; your own bids say so.
create or replace function horsegpt.auction_bid_history(p_lot uuid)
returns table (amount_cents bigint, created_at timestamptz, bidder_label text, is_me boolean)
language sql stable security definer set search_path = '' as $$
  with firsts as (select b.bidder_id, min(b.created_at) f from horsegpt.event_auction_bids b where b.lot_id = p_lot group by b.bidder_id),
       labels as (select f.bidder_id, 'Bidder ' || row_number() over (order by f.f) lbl from firsts f)
  select b.amount_cents, b.created_at, lb.lbl, b.bidder_id = (select auth.uid())
  from horsegpt.event_auction_bids b join labels lb on lb.bidder_id = b.bidder_id
  where b.lot_id = p_lot and horsegpt.can_see_lot(p_lot)
  order by b.created_at desc
  limit 200;
$$;

-- ---------------------------------------------------------------------------
-- 4. Timing files: the person running the event confirms the file and publishes it through the existing door.
-- ---------------------------------------------------------------------------
create or replace function horsegpt.timing_upload_publish(p_upload uuid, p_name text)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare u horsegpt.result_uploads%rowtype;
begin
  select * into u from horsegpt.result_uploads r where r.id = p_upload for update;
  if not found or u.event_id is null or u.uploaded_by <> (select auth.uid()) or not horsegpt.can_run_event(u.event_id) then
    raise exception 'HG_NOT_ALLOWED' using errcode = '42501';
  end if;
  if u.status <> 'uploaded' then raise exception 'HG_BAD_STATUS: this file is already published or closed' using errcode = '22023'; end if;
  if p_name is null or char_length(btrim(p_name)) < 2 then raise exception 'HG_NAME_NEEDED: type your name' using errcode = '22023'; end if;
  update horsegpt.result_uploads set rights_confirmed_at = now(), rights_confirmed_name = left(btrim(p_name), 120) where id = p_upload;
  return horsegpt.upload_ready(p_upload, true);
end $$;

-- ---------------------------------------------------------------------------
-- 5. Row security
-- ---------------------------------------------------------------------------
alter table horsegpt.event_ticket_types enable row level security;
alter table horsegpt.event_ticket_types force row level security;
alter table horsegpt.event_visit_info enable row level security;
alter table horsegpt.event_visit_info force row level security;
alter table horsegpt.venue_map_pins enable row level security;
alter table horsegpt.venue_map_pins force row level security;
alter table horsegpt.event_saves enable row level security;
alter table horsegpt.event_saves force row level security;
alter table horsegpt.event_streams enable row level security;
alter table horsegpt.event_streams force row level security;
alter table horsegpt.event_auction_lots enable row level security;
alter table horsegpt.event_auction_lots force row level security;
alter table horsegpt.event_auction_bids enable row level security;
alter table horsegpt.event_auction_bids force row level security;

-- Event parts: anyone who can see the event reads; the people running it write.
create policy event_ticket_types_select on horsegpt.event_ticket_types for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_ticket_types_write on horsegpt.event_ticket_types for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy event_visit_info_select on horsegpt.event_visit_info for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_visit_info_write on horsegpt.event_visit_info for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy venue_map_pins_select on horsegpt.venue_map_pins for select to authenticated using (horsegpt.can_view_event(event_id));
create policy venue_map_pins_write on horsegpt.venue_map_pins for all to authenticated
  using (horsegpt.can_run_event(event_id)) with check (horsegpt.can_run_event(event_id));
create policy event_streams_select on horsegpt.event_streams for select to authenticated using (horsegpt.can_view_event(event_id));
create policy event_streams_write on horsegpt.event_streams for all to authenticated
  using (horsegpt.can_run_event(event_id))
  with check (horsegpt.can_run_event(event_id)
              and (class_id is null or exists (select 1 from horsegpt.classes c where c.id = class_id and c.event_id = event_streams.event_id)));

-- Saved events: your own list.
create policy event_saves_select on horsegpt.event_saves for select to authenticated using (user_id = (select auth.uid()));
create policy event_saves_insert on horsegpt.event_saves for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.can_view_event(event_id));
create policy event_saves_delete on horsegpt.event_saves for delete to authenticated using (user_id = (select auth.uid()));

-- Auctions: signed-in members see lots; sellers manage their own; bids only through auction_place_bid.
create policy auction_lots_select on horsegpt.event_auction_lots for select to authenticated
  using (seller_id = (select auth.uid()) or (horsegpt.is_member() and not horsegpt.blocked_by_me(seller_id)));
create policy auction_lots_insert on horsegpt.event_auction_lots for insert to authenticated
  with check (seller_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_manage_animal(animal_id))
              and (event_id is null or horsegpt.can_view_event(event_id)));
create policy auction_lots_update on horsegpt.event_auction_lots for update to authenticated
  using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()) and (animal_id is null or horsegpt.can_manage_animal(animal_id)));
create policy auction_lots_delete on horsegpt.event_auction_lots for delete to authenticated
  using (seller_id = (select auth.uid()) and bid_count = 0);
create policy auction_bids_select on horsegpt.event_auction_bids for select to authenticated
  using (bidder_id = (select auth.uid())
         or exists (select 1 from horsegpt.event_auction_lots l where l.id = lot_id and l.seller_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 6. Storage: private "event-media" bucket for venue maps and lot photos. Upload into your own folder;
--    signed-in members read (the screens show signed links).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-media', 'event-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy horsegpt_event_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'event-media' and (storage.foldername(name))[1] = (select auth.uid())::text and horsegpt.is_member());
create policy horsegpt_event_media_select on storage.objects for select to authenticated
  using (bucket_id = 'event-media' and horsegpt.is_member());
create policy horsegpt_event_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'event-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- 7. Grants (row security still decides rows). anon gets nothing.
-- ---------------------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['event_ticket_types', 'event_visit_info', 'venue_map_pins', 'event_saves', 'event_streams',
    'event_auction_lots', 'event_auction_bids'] loop
    execute format('revoke all on horsegpt.%I from anon, authenticated', t);
    execute format('grant all on horsegpt.%I to service_role', t);
    execute format('grant select on horsegpt.%I to authenticated', t);
  end loop;
end $$;
grant insert (event_id, name, price_cents, sale, buy_url, note, sort), update (name, price_cents, sale, buy_url, note, sort), delete
  on horsegpt.event_ticket_types to authenticated;
grant insert (event_id, parking, food, gates, getting_there, accessibility), update (parking, food, gates, getting_there, accessibility)
  on horsegpt.event_visit_info to authenticated;
grant insert (event_id, kind, label, x, y), update (kind, label, x, y), delete on horsegpt.venue_map_pins to authenticated;
grant insert (event_id), delete on horsegpt.event_saves to authenticated;
grant insert (event_id, class_id, day, title, kind, url, starts_at, ends_at, is_live),
  update (class_id, day, title, kind, url, starts_at, ends_at, is_live), delete on horsegpt.event_streams to authenticated;
grant insert (kind, title, description, animal_id, event_id, photo_paths, location, starting_cents, increment_cents, reserve_cents,
  starts_at, ends_at, soft_close_minutes, extend_minutes),
  update (kind, title, description, animal_id, photo_paths, location, starting_cents, increment_cents, reserve_cents, starts_at, ends_at,
  soft_close_minutes, extend_minutes, status), delete on horsegpt.event_auction_lots to authenticated;
-- event_auction_bids: no insert grant; auction_place_bid is the only way in.

revoke all on function horsegpt.guard_auction_lots(), horsegpt.guard_venue_pins(), horsegpt.auction_close_due(),
  horsegpt.can_see_lot(uuid), horsegpt.auction_place_bid(uuid, bigint), horsegpt.auction_close(uuid), horsegpt.auction_contact(uuid),
  horsegpt.auction_bid_history(uuid), horsegpt.timing_upload_publish(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.auction_close_due(), horsegpt.auction_close(uuid) to service_role;
grant execute on function horsegpt.can_see_lot(uuid), horsegpt.auction_place_bid(uuid, bigint), horsegpt.auction_close(uuid),
  horsegpt.auction_contact(uuid), horsegpt.auction_bid_history(uuid), horsegpt.timing_upload_publish(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Close lots on time (only where pg_cron is installed; screens also close a lot when it is opened after its end).
-- ---------------------------------------------------------------------------
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-auction-close', '* * * * *', 'select horsegpt.auction_close_due()');
  end if;
end $$;

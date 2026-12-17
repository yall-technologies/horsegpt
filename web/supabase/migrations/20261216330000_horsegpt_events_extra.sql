-- ===========================================================================
-- HorseGPT: event visits, event video, timing-file publish (2026-12-16, group c), TRIMMED before going live.
-- The "online auctions" part of the original file (event_auction_lots, event_auction_bids, auction_place_bid,
-- auction_close, auction_close_due cron job ...) was NOT applied: the live Wave 4 auctions
-- (horsegpt.auctions / auction_lots / auction_bids, 20261217050000) are the one auction system.
-- Original file kept at web/supabase/archive/20261216330000_horsegpt_events_extra.ORIGINAL.sql.
--
-- Sits on top of 20261216120000_horsegpt_horses_results.sql (events, classes, result_uploads) and
-- 20261216140000_horsegpt_profiles_social.sql (notify, notifications).
-- Schema horsegpt only. Nothing is readable or callable by signed-out visitors.
--
--   * Spectator tickets: ticket types per event, visit info (parking, food, gates, getting there, access),
--     a venue map (events.venue_map_path in the new private "event-media" bucket) with labelled pins; saved events.
--   * Event video: live stream and replay links per event, optionally per class or day.
--   * Timing files: timing_upload_publish lets the person running the event confirm and publish an upload.
--
-- CHANGES TO EXISTING OBJECTS: none (new tables, functions, one bucket, 3 storage policies).
-- UNDO: web/supabase/undo/UNDO_20261216330000_horsegpt_events_extra.sql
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

-- ---------------------------------------------------------------------------
-- 6. Storage: private "event-media" bucket for venue maps. Upload into your own folder;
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
  foreach t in array array['event_ticket_types', 'event_visit_info', 'venue_map_pins', 'event_saves', 'event_streams'] loop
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
revoke all on function horsegpt.guard_venue_pins(), horsegpt.timing_upload_publish(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.timing_upload_publish(uuid, text) to authenticated;

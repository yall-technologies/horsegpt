-- (The older barn_care tables horsegpt.bookings + horsegpt.booking_slots are barn-internal and have no screen; this is the open, member-to-member booking.)
-- Lesson, stall and service booking (checklist #168, design wave C).
-- A member (trainer, barn, farrier, any business) opens a bookable thing with weekly open times.
-- Other members pick an open slot, the owner confirms or declines, both get in-app alerts,
-- a day-before reminder, and a calendar file with a 1-hour phone alarm.
-- TEXT reminders and confirm-by-reply wait on Twilio keys from Kinnon: column remind_text is stored, nothing is texted.
--
-- UNDO:
--   select cron.unschedule('horsegpt-booking-reminders');
--   drop table if exists horsegpt.offer_bookings, horsegpt.booking_offers cascade;
--   drop function if exists horsegpt.booking_offer_save(uuid, text, text, text, text, int, int, int, jsonb, text, boolean, uuid),
--     horsegpt.booking_open_slots(uuid, date, int), horsegpt.booking_request(uuid, timestamptz, text, text),
--     horsegpt.booking_set_status(uuid, text, text), horsegpt.my_bookings(), horsegpt.booking_offers_open(text),
--     horsegpt.my_booking_offers(), horsegpt.run_booking_reminders();

create table horsegpt.booking_offers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  kind text not null check (kind in ('lesson', 'stall', 'service')),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  place text check (place is null or char_length(place) <= 200),
  details text check (details is null or char_length(details) <= 2000),
  minutes int not null default 60 check (minutes between 15 and 1440),
  capacity int not null default 1 check (capacity between 1 and 200),
  price_cents int check (price_cents is null or price_cents between 0 and 10000000),
  -- [{ "dow": 0-6 (0 = Sunday), "start": "HH:MM", "end": "HH:MM" }, ...] in the offer's time zone
  open_times jsonb not null default '[]'::jsonb check (jsonb_typeof(open_times) = 'array' and jsonb_array_length(open_times) <= 50),
  tz text not null default 'America/Denver' check (char_length(tz) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index booking_offers_owner_idx on horsegpt.booking_offers (owner_id);
create index booking_offers_open_idx on horsegpt.booking_offers (kind) where active;
alter table horsegpt.booking_offers enable row level security;
alter table horsegpt.booking_offers force row level security;
create policy booking_offers_select on horsegpt.booking_offers for select to authenticated
  using (active and horsegpt.is_member() or owner_id = (select auth.uid()) or horsegpt.is_admin());

create table horsegpt.offer_bookings (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references horsegpt.booking_offers (id) on delete cascade,
  booker_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  horse_name text check (horse_name is null or char_length(horse_name) <= 120),
  note text check (note is null or char_length(note) <= 1000),
  status text not null default 'requested' check (status in ('requested', 'confirmed', 'declined', 'cancelled')),
  owner_note text check (owner_note is null or char_length(owner_note) <= 500),
  remind_text boolean not null default false,          -- waits on Twilio keys; nothing is texted yet
  reminded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offer_bookings_offer_idx on horsegpt.offer_bookings (offer_id, starts_at);
create index offer_bookings_booker_idx on horsegpt.offer_bookings (booker_id, starts_at);
create index offer_bookings_remind_idx on horsegpt.offer_bookings (starts_at) where status = 'confirmed' and reminded_at is null;
alter table horsegpt.offer_bookings enable row level security;
alter table horsegpt.offer_bookings force row level security;
create policy offer_bookings_select on horsegpt.offer_bookings for select to authenticated
  using (booker_id = (select auth.uid())
         or exists (select 1 from horsegpt.booking_offers o where o.id = offer_id and o.owner_id = (select auth.uid()))
         or horsegpt.is_admin());
-- All writes go through the functions below (no insert/update/delete policies).

-- Create or change a bookable thing. p_id null = new.
create or replace function horsegpt.booking_offer_save(p_id uuid, p_kind text, p_title text, p_place text, p_details text,
  p_minutes int, p_capacity int, p_price_cents int, p_open_times jsonb, p_tz text, p_active boolean default true, p_profile_id uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; w jsonb;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(p_open_times) <> 'array' then raise exception 'HG_BAD_TIMES: open times' using errcode = '22023'; end if;
  for w in select * from jsonb_array_elements(p_open_times) loop
    if (w->>'dow') !~ '^[0-6]$' or (w->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or (w->>'end') !~ '^([01][0-9]|2[0-4]):[0-5][0-9]$'
       or (w->>'end') <= (w->>'start') then
      raise exception 'HG_BAD_TIMES: each open time needs a day, a start and a later end' using errcode = '22023';
    end if;
  end loop;
  if p_tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then
    raise exception 'HG_BAD_TZ: unknown time zone' using errcode = '22023';
  end if;
  if p_profile_id is not null and not exists (select 1 from horsegpt.profiles pr where pr.id = p_profile_id and pr.owner_id = v_me) then
    p_profile_id := null;
  end if;
  if p_id is null then
    if (select count(*) from horsegpt.booking_offers where owner_id = v_me) >= 50 then
      raise exception 'HG_LIMIT: 50 bookable things per member' using errcode = '54000';
    end if;
    insert into horsegpt.booking_offers (owner_id, profile_id, kind, title, place, details, minutes, capacity, price_cents, open_times, tz, active)
    values (v_me, p_profile_id, p_kind, btrim(p_title), nullif(btrim(p_place), ''), nullif(btrim(p_details), ''), p_minutes, p_capacity,
            p_price_cents, p_open_times, p_tz, coalesce(p_active, true))
    returning id into v_id;
  else
    update horsegpt.booking_offers set kind = p_kind, title = btrim(p_title), place = nullif(btrim(p_place), ''),
      details = nullif(btrim(p_details), ''), minutes = p_minutes, capacity = p_capacity, price_cents = p_price_cents,
      open_times = p_open_times, tz = p_tz, active = coalesce(p_active, true), profile_id = p_profile_id, updated_at = now()
    where id = p_id and owner_id = v_me returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;

-- Open slots for one offer from p_from for p_days days (max 31). Full slots and past slots are left out.
create or replace function horsegpt.booking_open_slots(p_offer uuid, p_from date default current_date, p_days int default 14)
returns table (starts_at timestamptz, ends_at timestamptz, spots_left int)
language sql stable security definer set search_path = '' as $$
  with o as (
    select * from horsegpt.booking_offers bo
    where bo.id = p_offer and horsegpt.is_member() and (bo.active or bo.owner_id = (select auth.uid()))
  ), d as (
    select (p_from + g)::date as day from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 31) - 1) g
  ), w as (
    select o.id, o.minutes, o.capacity, o.tz, d.day, (t->>'start')::time as st, (case when t->>'end' = '24:00' then '23:59:59' else t->>'end' end)::time as en
    from o cross join d cross join lateral jsonb_array_elements(o.open_times) t
    where (t->>'dow')::int = extract(dow from d.day)::int
  ), s as (
    select w.id, w.capacity, (w.day + w.st + make_interval(mins => w.minutes * k)) as local_start, w.minutes, w.tz
    from w cross join lateral generate_series(0, greatest(floor(extract(epoch from (w.en - w.st)) / 60 / w.minutes)::int - 1, -1)) k
  )
  select (s.local_start at time zone s.tz) as starts_at,
         ((s.local_start + make_interval(mins => s.minutes)) at time zone s.tz) as ends_at,
         s.capacity - (select count(*)::int from horsegpt.offer_bookings b
                       where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                         and b.starts_at = (s.local_start at time zone s.tz)) as spots_left
  from s
  where (s.local_start at time zone s.tz) > now()
    and s.capacity > (select count(*) from horsegpt.offer_bookings b
                      where b.offer_id = s.id and b.status in ('requested', 'confirmed')
                        and b.starts_at = (s.local_start at time zone s.tz))
  order by 1;
$$;

-- Ask for a slot. Owner gets an in-app alert to confirm or decline.
create or replace function horsegpt.booking_request(p_offer uuid, p_starts_at timestamptz, p_horse text default null, p_note text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); o record; v_id uuid; v_slot record;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into o from horsegpt.booking_offers where id = p_offer and active;
  if o.id is null then raise exception 'HG_NOT_FOUND: this booking is not open' using errcode = 'P0002'; end if;
  if o.owner_id = v_me then raise exception 'HG_OWN: you can''t book your own slot' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.offer_bookings where booker_id = v_me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_LIMIT: 20 bookings a day' using errcode = '54000';
  end if;
  perform pg_advisory_xact_lock(hashtext(p_offer::text || p_starts_at::text));
  select * into v_slot from horsegpt.booking_open_slots(p_offer, (p_starts_at at time zone o.tz)::date, 1) s where s.starts_at = p_starts_at;
  if v_slot.starts_at is null then raise exception 'HG_TAKEN: that time is no longer open' using errcode = '23P01'; end if;
  if exists (select 1 from horsegpt.offer_bookings where offer_id = p_offer and booker_id = v_me and starts_at = p_starts_at and status in ('requested', 'confirmed')) then
    raise exception 'HG_DUP: you already asked for this time' using errcode = '23505';
  end if;
  insert into horsegpt.offer_bookings (offer_id, booker_id, starts_at, ends_at, horse_name, note)
  values (p_offer, v_me, p_starts_at, v_slot.ends_at, nullif(left(btrim(p_horse), 120), ''), nullif(left(btrim(p_note), 1000), ''))
  returning id into v_id;
  perform horsegpt.notify(o.owner_id, 'reminders', 'booking_request', 'New booking request: ' || o.title,
    to_char(p_starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM') || coalesce(' · ' || nullif(btrim(p_horse), ''), ''),
    '/book/manage', v_me, 'booking', v_id);
  return v_id;
end $$;

-- Owner confirms or declines; booker cancels. Each side gets an in-app alert.
create or replace function horsegpt.booking_set_status(p_id uuid, p_status text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); b record; o record; v_when text;
begin
  select * into b from horsegpt.offer_bookings where id = p_id;
  if b.id is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  select * into o from horsegpt.booking_offers where id = b.offer_id;
  v_when := to_char(b.starts_at at time zone o.tz, 'Dy Mon DD, HH12:MI AM');
  if p_status in ('confirmed', 'declined') then
    if o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status not in ('requested', 'confirmed') then raise exception 'HG_CLOSED: this booking was already closed' using errcode = '22023'; end if;
    update horsegpt.offer_bookings set status = p_status, owner_note = nullif(left(btrim(p_note), 500), ''), updated_at = now() where id = p_id;
    perform horsegpt.notify(b.booker_id, 'reminders', 'booking_' || p_status,
      (case p_status when 'confirmed' then 'Booked: ' else 'Not available: ' end) || o.title,
      v_when || coalesce(' · ' || nullif(btrim(p_note), ''), ''), '/book', v_me, 'booking', p_id);
  elsif p_status = 'cancelled' then
    if b.booker_id <> v_me and o.owner_id <> v_me then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
    if b.status in ('declined', 'cancelled') then return b.status; end if;
    update horsegpt.offer_bookings set status = 'cancelled', updated_at = now() where id = p_id;
    perform horsegpt.notify(case when v_me = b.booker_id then o.owner_id else b.booker_id end, 'reminders', 'booking_cancelled',
      'Cancelled: ' || o.title, v_when, case when v_me = b.booker_id then '/book/manage' else '/book' end, v_me, 'booking', p_id);
  else
    raise exception 'HG_BAD_STATUS' using errcode = '22023';
  end if;
  return p_status;
end $$;

-- My bookings (as the rider) with the offer's name and place.
create or replace function horsegpt.my_bookings()
returns table (id uuid, offer_id uuid, title text, kind text, place text, tz text, starts_at timestamptz, ends_at timestamptz,
  horse_name text, note text, status text, owner_note text)
language sql stable security definer set search_path = '' as $$
  select b.id, b.offer_id, o.title, o.kind, o.place, o.tz, b.starts_at, b.ends_at, b.horse_name, b.note, b.status, b.owner_note
  from horsegpt.offer_bookings b join horsegpt.booking_offers o on o.id = b.offer_id
  where b.booker_id = (select auth.uid())
  order by (b.starts_at < now()), case when b.starts_at >= now() then b.starts_at end, b.starts_at desc
  limit 200;
$$;

-- Open things to book, newest first, optional kind filter.
create or replace function horsegpt.booking_offers_open(p_kind text default null)
returns table (id uuid, kind text, title text, place text, details text, minutes int, capacity int, price_cents int, tz text,
  owner_name text, profile_slug text, is_mine boolean)
language sql stable security definer set search_path = '' as $$
  select o.id, o.kind, o.title, o.place, o.details, o.minutes, o.capacity, o.price_cents, o.tz,
         coalesce(pr.name, 'A HorseGPT member'), pr.slug, o.owner_id = (select auth.uid())
  from horsegpt.booking_offers o left join horsegpt.profiles pr on pr.id = o.profile_id
  where o.active and horsegpt.is_member() and (p_kind is null or o.kind = p_kind)
  order by o.created_at desc limit 200;
$$;

-- For owners: my bookable things and every booking on them.
create or replace function horsegpt.my_booking_offers()
returns table (offer jsonb, bookings jsonb)
language sql stable security definer set search_path = '' as $$
  select to_jsonb(o) - 'owner_id',
         coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'starts_at', b.starts_at, 'ends_at', b.ends_at, 'status', b.status,
                    'horse_name', b.horse_name, 'note', b.note,
                    'booker', coalesce((select a.first_name || ' ' || left(a.last_name, 1) || '.' from horsegpt.accounts a where a.user_id = b.booker_id), 'A member'))
                    order by b.starts_at)
                   from horsegpt.offer_bookings b where b.offer_id = o.id and b.starts_at > now() - interval '7 days'), '[]'::jsonb)
  from horsegpt.booking_offers o where o.owner_id = (select auth.uid())
  order by o.created_at desc;
$$;

-- Hourly: a reminder the day before each confirmed booking (in-app; email follows the member's alert settings).
create or replace function horsegpt.run_booking_reminders()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare r record; v_n int := 0;
begin
  for r in select b.id, b.booker_id, b.starts_at, o.owner_id, o.title, o.tz from horsegpt.offer_bookings b
           join horsegpt.booking_offers o on o.id = b.offer_id
           where b.status = 'confirmed' and b.reminded_at is null and b.starts_at between now() and now() + interval '24 hours'
  loop
    perform horsegpt.notify(r.booker_id, 'reminders', 'booking_reminder', 'Tomorrow: ' || r.title,
      to_char(r.starts_at at time zone r.tz, 'Dy Mon DD, HH12:MI AM'), '/book', null, 'booking', r.id);
    perform horsegpt.notify(r.owner_id, 'reminders', 'booking_reminder', 'Tomorrow: ' || r.title,
      to_char(r.starts_at at time zone r.tz, 'Dy Mon DD, HH12:MI AM'), '/book/manage', null, 'booking', r.id);
    update horsegpt.offer_bookings set reminded_at = now() where id = r.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-booking-reminders', '7 * * * *', 'select horsegpt.run_booking_reminders()');
  end if;
end $$;

revoke all on table horsegpt.booking_offers, horsegpt.offer_bookings from anon;
grant select on table horsegpt.booking_offers, horsegpt.offer_bookings to authenticated;
revoke all on function horsegpt.booking_offer_save(uuid, text, text, text, text, int, int, int, jsonb, text, boolean, uuid) from public, anon;
revoke all on function horsegpt.booking_open_slots(uuid, date, int) from public, anon;
revoke all on function horsegpt.booking_request(uuid, timestamptz, text, text) from public, anon;
revoke all on function horsegpt.booking_set_status(uuid, text, text) from public, anon;
revoke all on function horsegpt.my_bookings() from public, anon;
revoke all on function horsegpt.booking_offers_open(text) from public, anon;
revoke all on function horsegpt.my_booking_offers() from public, anon;
revoke all on function horsegpt.run_booking_reminders() from public, anon, authenticated;
grant execute on function horsegpt.booking_offer_save(uuid, text, text, text, text, int, int, int, jsonb, text, boolean, uuid) to authenticated;
grant execute on function horsegpt.booking_open_slots(uuid, date, int) to authenticated;
grant execute on function horsegpt.booking_request(uuid, timestamptz, text, text) to authenticated;
grant execute on function horsegpt.booking_set_status(uuid, text, text) to authenticated;
grant execute on function horsegpt.my_bookings() to authenticated;
grant execute on function horsegpt.booking_offers_open(text) to authenticated;
grant execute on function horsegpt.my_booking_offers() to authenticated;

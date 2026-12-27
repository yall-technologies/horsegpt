-- Trips: who is going, every horse on the trailer with its feed and pick-up plan, the route, check-ins people on the trip can follow, and packing lists to use again.
-- Additive. Undo: supabase/undo/UNDO_20261226060100_horsegpt_travel_trips.sql

alter table horsegpt.trips add column if not exists purpose text check (purpose in ('show', 'vet', 'breeding', 'embryo_flush', 'foaling', 'boarding', 'training', 'sale', 'trail_ride', 'moving', 'other'));
alter table horsegpt.trips add column if not exists transport text not null default 'own_rig' check (transport in ('own_rig', 'friend_rig', 'hired'));
alter table horsegpt.trips add column if not exists leave_time time;
alter table horsegpt.trips add column if not exists truck_id uuid references horsegpt.equipment (id) on delete set null;
alter table horsegpt.trips add column if not exists from_place text check (char_length(from_place) <= 200);
alter table horsegpt.trips add column if not exists from_lat double precision check (from_lat between -90 and 90);
alter table horsegpt.trips add column if not exists from_lng double precision check (from_lng between -180 and 180);
alter table horsegpt.trips add column if not exists to_lat double precision check (to_lat between -90 and 90);
alter table horsegpt.trips add column if not exists to_lng double precision check (to_lng between -180 and 180);
alter table horsegpt.trips add column if not exists miles integer check (miles between 1 and 20000);
alter table horsegpt.trips add column if not exists fuel_mpg numeric(4,1) check (fuel_mpg > 0 and fuel_mpg <= 60);
alter table horsegpt.trips add column if not exists fuel_price_cents integer check (fuel_price_cents between 1 and 5000);
alter table horsegpt.trips add column if not exists road_status text not null default 'planned' check (road_status in ('planned', 'on_road', 'arrived', 'home'));
create index if not exists trips_truck_idx on horsegpt.trips (truck_id) where truck_id is not null;

create table if not exists horsegpt.trip_people (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references horsegpt.trips (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  person_name text check (char_length(btrim(person_name)) between 1 and 80),
  role text not null default 'helper' check (role in ('driver', 'helper', 'hauler', 'rider', 'horse_owner', 'follower')),
  status text not null default 'invited' check (status in ('listed', 'invited', 'accepted', 'declined')),
  share_until date,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (trip_id, user_id), check ((user_id is null) = (status = 'listed')), check (user_id is not null or person_name is not null)
);
create index if not exists trip_people_user_idx on horsegpt.trip_people (user_id) where user_id is not null;
create index if not exists trip_people_added_idx on horsegpt.trip_people (added_by, created_at desc) where added_by is not null;
comment on table horsegpt.trip_people is 'Who is going on a trip or following it: members who were asked, or just a name.';

create table if not exists horsegpt.trip_horses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references horsegpt.trips (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  horse_name text not null check (char_length(btrim(horse_name)) between 1 and 120),
  owner_name text check (char_length(owner_name) <= 120),
  owner_user uuid references auth.users (id) on delete set null,
  feed_notes text check (char_length(feed_notes) <= 1000),
  care_notes text check (char_length(care_notes) <= 1000),
  pickup_place text check (char_length(pickup_place) <= 200),
  pickup_on date,
  pickup_time time,
  dropoff_place text check (char_length(dropoff_place) <= 200),
  dropoff_on date,
  dropoff_time time,
  stall text check (char_length(stall) <= 40),
  status text not null default 'listed' check (status in ('listed', 'loaded', 'delivered')),
  status_at timestamptz,
  request_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, animal_id)
);
create index if not exists trip_horses_animal_idx on horsegpt.trip_horses (animal_id) where animal_id is not null;
create index if not exists trip_horses_owner_idx on horsegpt.trip_horses (owner_user) where owner_user is not null;
comment on table horsegpt.trip_horses is 'Each horse on a trip, the owner''s or somebody else''s, with its feed, pick-up and delivery, and whether it is loaded or delivered.';

create table if not exists horsegpt.trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references horsegpt.trips (id) on delete cascade,
  stop_id uuid references horsegpt.travel_stops (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 160),
  place text check (char_length(place) <= 200),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  reason text not null default 'rest' check (reason in ('rest', 'overnight', 'fuel', 'pickup', 'dropoff', 'vet', 'show', 'other')),
  arrive_on date,
  arrive_time time,
  nights integer check (nights between 0 and 60),
  booked boolean not null default false,
  confirmation text check (char_length(confirmation) <= 80),
  phone text check (phone ~ '^[0-9+() .-]{7,25}$'),
  notes text check (char_length(notes) <= 500),
  sort integer not null default 0,
  reached_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_stops_trip_idx on horsegpt.trip_stops (trip_id, sort);
create index if not exists trip_stops_stop_idx on horsegpt.trip_stops (stop_id) where stop_id is not null;
comment on table horsegpt.trip_stops is 'The stops on a trip, in order.';

create table if not exists horsegpt.trip_updates (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references horsegpt.trips (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null check (kind in ('left', 'stopped', 'back_on_road', 'delay', 'problem', 'arrived', 'heading_home', 'home', 'loaded', 'delivered', 'note')),
  body text check (char_length(body) <= 500),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  created_at timestamptz not null default now()
);
create index if not exists trip_updates_trip_idx on horsegpt.trip_updates (trip_id, created_at desc);
create index if not exists trip_updates_user_idx on horsegpt.trip_updates (user_id, created_at desc);
comment on table horsegpt.trip_updates is 'Check-ins from the road that everyone on the trip can read.';

create table if not exists horsegpt.packing_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  items text[] not null default '{}' check (cardinality(items) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, name)
);
comment on table horsegpt.packing_lists is 'Packing lists a member saved to use again. Only they read them.';

-- What the signed-in member is on a trip: edit, team, or the role they accepted. Null means they can't see it.
create or replace function horsegpt.trip_role(p_trip uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when t.barn_id is null and t.created_by = (select auth.uid()) then 'edit'
    when t.barn_id is not null and horsegpt.barn_can(t.barn_id, 'edit') then 'edit'
    when t.barn_id is not null and horsegpt.barn_can(t.barn_id, 'team') then 'team'
    else (select p.role from horsegpt.trip_people p
           where p.trip_id = t.id and p.user_id = (select auth.uid()) and p.status = 'accepted' and (p.share_until is null or p.share_until >= current_date)
             and horsegpt.flag_on('trip_sharing') and horsegpt.is_member() and not horsegpt.blocked_either(t.created_by)) end
  from horsegpt.trips t where t.id = p_trip;
$$;
-- True for the trip's owner and for the people who handle the horses on it.
create or replace function horsegpt.trip_hand(p_trip uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(horsegpt.trip_role(p_trip) in ('edit', 'driver', 'helper', 'hauler'), false);
$$;

create or replace function horsegpt.guard_trip_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_max integer := horsegpt.setting_int('trip_rows_max'); v_n integer;
begin
  if tg_table_name = 'trip_horses' then select count(*) into v_n from horsegpt.trip_horses x where x.trip_id = new.trip_id;
  elsif tg_table_name = 'trip_people' then select count(*) into v_n from horsegpt.trip_people x where x.trip_id = new.trip_id;
  else select count(*) into v_n from horsegpt.trip_stops x where x.trip_id = new.trip_id; end if;
  if v_n >= v_max then raise exception 'HG_LIMIT: % on a trip', v_max using errcode = '54000'; end if;
  return new;
end $$;
create or replace function horsegpt.guard_packing_lists()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.packing_lists x where x.owner_id = new.owner_id) >= horsegpt.setting_int('packing_lists_max') then
    raise exception 'HG_LIMIT: % packing lists', horsegpt.setting_int('packing_lists_max') using errcode = '54000';
  end if;
  return new;
end $$;
create trigger trip_horses_limit before insert on horsegpt.trip_horses for each row execute function horsegpt.guard_trip_rows();
create trigger trip_people_limit before insert on horsegpt.trip_people for each row execute function horsegpt.guard_trip_rows();
create trigger trip_stops_limit before insert on horsegpt.trip_stops for each row execute function horsegpt.guard_trip_rows();
create trigger packing_lists_limit before insert on horsegpt.packing_lists for each row execute function horsegpt.guard_packing_lists();
create trigger trip_horses_touch before update on horsegpt.trip_horses for each row execute function horsegpt.touch_updated_at();
create trigger trip_stops_touch before update on horsegpt.trip_stops for each row execute function horsegpt.touch_updated_at();
create trigger packing_lists_touch before update on horsegpt.packing_lists for each row execute function horsegpt.touch_updated_at();

alter table horsegpt.trip_people enable row level security;
alter table horsegpt.trip_people force row level security;
alter table horsegpt.trip_horses enable row level security;
alter table horsegpt.trip_horses force row level security;
alter table horsegpt.trip_stops enable row level security;
alter table horsegpt.trip_stops force row level security;
alter table horsegpt.trip_updates enable row level security;
alter table horsegpt.trip_updates force row level security;
alter table horsegpt.packing_lists enable row level security;
alter table horsegpt.packing_lists force row level security;

create policy trip_people_read on horsegpt.trip_people for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.trip_role(trip_id) = 'team' or horsegpt.trip_hand(trip_id));
create policy trip_horses_read on horsegpt.trip_horses for select to authenticated
  using (horsegpt.trip_role(trip_id) = 'team' or horsegpt.trip_hand(trip_id) or (owner_user = (select auth.uid()) and horsegpt.trip_role(trip_id) is not null));
create policy trip_horses_add on horsegpt.trip_horses for insert to authenticated
  with check (horsegpt.trip_role(trip_id) = 'edit' and (animal_id is null or horsegpt.can_view_animal(animal_id)));
create policy trip_horses_edit on horsegpt.trip_horses for update to authenticated
  using (horsegpt.trip_role(trip_id) = 'edit') with check (horsegpt.trip_role(trip_id) = 'edit');
create policy trip_horses_drop on horsegpt.trip_horses for delete to authenticated using (horsegpt.trip_role(trip_id) = 'edit');
create policy trip_stops_read on horsegpt.trip_stops for select to authenticated using (horsegpt.trip_role(trip_id) = 'team' or horsegpt.trip_hand(trip_id));
create policy trip_stops_add on horsegpt.trip_stops for insert to authenticated with check (horsegpt.trip_role(trip_id) = 'edit');
create policy trip_stops_edit on horsegpt.trip_stops for update to authenticated
  using (horsegpt.trip_role(trip_id) = 'edit') with check (horsegpt.trip_role(trip_id) = 'edit');
create policy trip_stops_drop on horsegpt.trip_stops for delete to authenticated using (horsegpt.trip_role(trip_id) = 'edit');
create policy trip_updates_read on horsegpt.trip_updates for select to authenticated using (horsegpt.trip_role(trip_id) is not null);
create policy packing_lists_mine on horsegpt.packing_lists for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (select horsegpt.is_member()));

revoke all on horsegpt.trip_people, horsegpt.trip_horses, horsegpt.trip_stops, horsegpt.trip_updates, horsegpt.packing_lists from public, anon, authenticated;
grant select on horsegpt.trip_people, horsegpt.trip_horses, horsegpt.trip_stops, horsegpt.trip_updates, horsegpt.packing_lists to authenticated;
grant insert (trip_id, animal_id, horse_name, owner_name, feed_notes, care_notes, pickup_place, pickup_on, pickup_time, dropoff_place, dropoff_on, dropoff_time, stall),
      update (horse_name, owner_name, feed_notes, care_notes, pickup_place, pickup_on, pickup_time, dropoff_place, dropoff_on, dropoff_time, stall), delete on horsegpt.trip_horses to authenticated;
grant insert (trip_id, stop_id, name, place, lat, lng, reason, arrive_on, arrive_time, nights, booked, confirmation, phone, notes, sort),
      update (name, place, lat, lng, reason, arrive_on, arrive_time, nights, booked, confirmation, phone, notes, sort), delete on horsegpt.trip_stops to authenticated;
grant insert (name, items), update (name, items), delete on horsegpt.packing_lists to authenticated;
grant select, insert, update, delete on horsegpt.trip_people, horsegpt.trip_horses, horsegpt.trip_stops, horsegpt.trip_updates, horsegpt.packing_lists to service_role;

-- Tells everyone who accepted, and the owner, except the person who did it.
create or replace function horsegpt._trip_tell(p_trip uuid, p_kind text, p_title text, p_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select t.created_by uid from horsegpt.trips t where t.id = p_trip
           union select p.user_id from horsegpt.trip_people p where p.trip_id = p_trip and p.status = 'accepted' and (p.share_until is null or p.share_until >= current_date) loop
    perform horsegpt.notify(r.uid, 'reminders', p_kind, p_title, p_body, '/travel/trips/' || p_trip, (select auth.uid()), 'trip', p_trip);
  end loop;
end $$;

create or replace function horsegpt.trip_person_add(p_trip uuid, p_user uuid, p_name text, p_role text, p_until date default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; t horsegpt.trips%rowtype; v_why text;
begin
  if coalesce(horsegpt.trip_role(p_trip), '') <> 'edit' then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  select * into t from horsegpt.trips where id = p_trip;
  if p_user is null then
    insert into horsegpt.trip_people (trip_id, person_name, role, status, added_by) values (p_trip, btrim(p_name), p_role, 'listed', v_me) returning id into v_id;
    return v_id;
  end if;
  if not horsegpt.flag_on('trip_sharing') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  v_why := horsegpt.dm_can_message(p_user);
  if v_why <> 'ok' then raise exception 'HG_DM_NOT_ALLOWED: %', v_why using errcode = '42501'; end if;
  if (select count(*) from horsegpt.trip_people x where x.added_by = v_me and x.user_id is not null and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('trip_people_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('trip_people_per_day') using errcode = '54000';
  end if;
  insert into horsegpt.trip_people as x (trip_id, user_id, role, status, share_until, added_by)
  values (p_trip, p_user, p_role, 'invited', coalesce(p_until, coalesce(t.return_on, t.leave_on) + horsegpt.setting_int('trip_share_days')), v_me)
  on conflict (trip_id, user_id) do update set share_until = excluded.share_until, role = excluded.role,
    status = case when x.status = 'accepted' and x.role = excluded.role then 'accepted' else 'invited' end
  returning id into v_id;
  -- Asking the same person about the same trip over and over tells them once a day.
  if not exists (select 1 from horsegpt.notifications n where n.user_id = p_user and n.kind = 'trip_invite' and n.ref_id = p_trip and n.created_at > now() - interval '1 day') then
    perform horsegpt.notify(p_user, 'reminders', 'trip_invite', horsegpt.display_name(v_me) || ' asked you along: ' || t.title, null, '/travel/trips/' || p_trip, v_me, 'trip', p_trip);
  end if;
  return v_id;
end $$;

create or replace function horsegpt.trip_person_answer(p_trip uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); t horsegpt.trips%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into t from horsegpt.trips where id = p_trip;
  if not found or horsegpt.blocked_either(t.created_by) then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  update horsegpt.trip_people set status = case when p_yes then 'accepted' else 'declined' end
   where trip_id = p_trip and user_id = v_me and status in ('invited', 'accepted') and (share_until is null or share_until >= current_date);
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform horsegpt.notify(t.created_by, 'reminders', 'trip_answer', horsegpt.display_name(v_me) || case when p_yes then ' is coming: ' else ' can''t come: ' end || t.title, null, '/travel/trips/' || p_trip, v_me, 'trip', p_trip);
end $$;

create or replace function horsegpt.trip_person_drop(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare r horsegpt.trip_people%rowtype;
begin
  select * into r from horsegpt.trip_people where id = p_id;
  if not found then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if r.user_id is distinct from (select auth.uid()) and coalesce(horsegpt.trip_role(r.trip_id), '') <> 'edit' then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  delete from horsegpt.trip_people where id = p_id;
end $$;

-- A check-in from the road. The trip's own status follows it.
create or replace function horsegpt.trip_update_add(p_trip uuid, p_kind text, p_body text default null, p_lat double precision default null, p_lng double precision default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_title text;
begin
  if not horsegpt.trip_hand(p_trip) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if (select count(*) from horsegpt.trip_updates x where x.user_id = v_me and x.created_at > now() - interval '1 day') >= horsegpt.setting_int('trip_updates_per_day') then
    raise exception 'HG_RATE_LIMIT: % a day', horsegpt.setting_int('trip_updates_per_day') using errcode = '54000';
  end if;
  if p_kind = 'note' and coalesce(btrim(p_body), '') = '' then raise exception 'HG_EMPTY' using errcode = '22023'; end if;
  insert into horsegpt.trip_updates (trip_id, user_id, kind, body, lat, lng) values (p_trip, v_me, p_kind, nullif(btrim(p_body), ''), p_lat, p_lng) returning id into v_id;
  update horsegpt.trips set road_status = case p_kind when 'left' then 'on_road' when 'heading_home' then 'on_road' when 'back_on_road' then 'on_road' when 'arrived' then 'arrived' when 'home' then 'home' else road_status end
   where id = p_trip returning title into v_title;
  perform horsegpt._trip_tell(p_trip, 'trip_update', v_title || ': ' || case p_kind when 'left' then 'on the road' when 'stopped' then 'stopped for a break' when 'back_on_road' then 'back on the road'
    when 'delay' then 'running late' when 'problem' then 'there is a problem' when 'arrived' then 'arrived' when 'heading_home' then 'heading home' when 'home' then 'home safe' when 'loaded' then 'horses loaded' when 'delivered' then 'horses delivered' else 'a note' end, nullif(btrim(p_body), ''));
  return v_id;
end $$;

-- Loaded, delivered, or back to listed. The horse's owner is told.
create or replace function horsegpt.trip_horse_mark(p_id uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare h horsegpt.trip_horses%rowtype;
begin
  select * into h from horsegpt.trip_horses where id = p_id for update;
  if not found or not horsegpt.trip_hand(h.trip_id) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  if h.status = p_status then return; end if;
  update horsegpt.trip_horses set status = p_status, status_at = now() where id = p_id;
  if p_status <> 'listed' then
    perform horsegpt.notify(h.owner_user, 'reminders', 'trip_horse', h.horse_name || case p_status when 'loaded' then ' is loaded' else ' was delivered' end, null, '/travel/trips/' || h.trip_id, (select auth.uid()), 'trip', h.trip_id);
  end if;
end $$;

-- Marks one of the trip's own picked horses, which has no line of its own until somebody writes details or marks it.
create or replace function horsegpt.trip_own_horse_mark(p_trip uuid, p_animal uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.trip_hand(p_trip) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  insert into horsegpt.trip_horses (trip_id, animal_id, horse_name)
  select t.id, a.id, left(coalesce(nullif(btrim(a.barn_name), ''), a.name), 120) from horsegpt.trips t join horsegpt.animals a on a.id = any (t.animal_ids)
   where t.id = p_trip and a.id = p_animal
  on conflict (trip_id, animal_id) do nothing;
  select id into v_id from horsegpt.trip_horses where trip_id = p_trip and animal_id = p_animal;
  if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = 'P0002'; end if;
  perform horsegpt.trip_horse_mark(v_id, p_status);
end $$;

create or replace function horsegpt.trip_stop_reached(p_id uuid, p_yes boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_trip uuid;
begin
  select trip_id into v_trip from horsegpt.trip_stops where id = p_id;
  if v_trip is null or not horsegpt.trip_hand(v_trip) then raise exception 'HG_NOT_YOURS' using errcode = '42501'; end if;
  update horsegpt.trip_stops set reached_at = case when p_yes then now() end where id = p_id;
end $$;

-- Trips other people shared with me, asked or accepted.
create or replace function horsegpt.trips_shared_with_me()
returns table (trip_id uuid, title text, leave_on date, return_on date, destination text, owner_name text, role text, status text, road_status text)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.leave_on, t.return_on, t.destination, horsegpt.display_name(t.created_by), p.role, p.status, t.road_status
    from horsegpt.trip_people p join horsegpt.trips t on t.id = p.trip_id
   where p.user_id = (select auth.uid()) and p.status in ('invited', 'accepted') and (p.share_until is null or p.share_until >= current_date)
     and horsegpt.is_member() and horsegpt.flag_on('trip_sharing') and not horsegpt.blocked_either(t.created_by)
   order by t.leave_on;
$$;

-- One shared trip. Asked but not answered: only the headline. Followers and horse owners: the route without booking numbers, and only their own horses.
create or replace function horsegpt.trip_shared(p_trip uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'title', t.title, 'leave_on', t.leave_on, 'leave_time', t.leave_time, 'return_on', t.return_on, 'from_state', t.from_state, 'to_states', t.to_states, 'destination', t.destination,
      'road_status', t.road_status, 'purpose', t.purpose, 'owner_id', t.created_by, 'owner_name', horsegpt.display_name(t.created_by), 'role', p.role, 'status', p.status, 'person_id', p.id, 'share_until', p.share_until, 'hand', v.hand)
    || case when p.status <> 'accepted' then '{}'::jsonb else jsonb_build_object(
      'notes', case when v.hand then t.notes end,
      'from_place', case when v.hand then t.from_place end,
      'rig', (select string_agg(e.name, ' and ') from horsegpt.equipment e where e.id in (t.trailer_id, t.truck_id)),
      'people', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(x.person_name, horsegpt.display_name(x.user_id)), 'role', x.role) order by x.created_at) from horsegpt.trip_people x
                           where x.trip_id = t.id and x.status in ('listed', 'accepted') and (v.hand or x.role in ('driver', 'hauler'))), '[]'::jsonb),
      'horses', coalesce((select jsonb_agg(jsonb_build_object('id', h.id, 'name', h.horse_name, 'owner_name', h.owner_name, 'feed_notes', h.feed_notes, 'care_notes', h.care_notes, 'pickup_place', h.pickup_place, 'pickup_on', h.pickup_on,
                              'pickup_time', h.pickup_time, 'dropoff_place', h.dropoff_place, 'dropoff_on', h.dropoff_on, 'dropoff_time', h.dropoff_time, 'stall', h.stall, 'status', h.status) order by h.created_at) from horsegpt.trip_horses h
                           where h.trip_id = t.id and (v.hand or h.owner_user = (select auth.uid()))), '[]'::jsonb),
      'other_horses', case when v.hand then coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', coalesce(nullif(btrim(a.barn_name), ''), a.name)) order by a.name, a.id) from horsegpt.animals a where a.id = any (t.animal_ids)
                              and not exists (select 1 from horsegpt.trip_horses h where h.trip_id = t.id and h.animal_id = a.id)), '[]'::jsonb) else '[]'::jsonb end,
      'stops', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'place', s.place, 'lat', s.lat, 'lng', s.lng, 'reason', s.reason, 'arrive_on', s.arrive_on, 'arrive_time', s.arrive_time, 'nights', s.nights, 'reached_at', s.reached_at,
                              'phone', case when v.hand then s.phone end, 'confirmation', case when v.hand then s.confirmation end, 'notes', case when v.hand then s.notes end) order by s.sort, s.created_at) from horsegpt.trip_stops s
                           where s.trip_id = t.id and (v.hand or s.reason not in ('pickup', 'dropoff'))), '[]'::jsonb)) end
    from horsegpt.trips t join horsegpt.trip_people p on p.trip_id = t.id and p.user_id = (select auth.uid())
    cross join lateral (select p.role in ('driver', 'helper', 'hauler') as hand) v
   where t.id = p_trip and p.status in ('invited', 'accepted') and (p.share_until is null or p.share_until >= current_date)
     and horsegpt.is_member() and horsegpt.flag_on('trip_sharing') and not horsegpt.blocked_either(t.created_by);
$$;

-- Names for the check-ins and people on one trip, for anyone who can see it.
create or replace function horsegpt.trip_updates_list(p_trip uuid)
returns table (id uuid, kind text, body text, lat double precision, lng double precision, by_name text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select u.id, u.kind, u.body, u.lat, u.lng, horsegpt.display_name(u.user_id), u.user_id = (select auth.uid()), u.created_at
    from horsegpt.trip_updates u where u.trip_id = p_trip and horsegpt.trip_role(p_trip) is not null order by u.created_at desc limit 200;
$$;
create or replace function horsegpt.trip_people_list(p_trip uuid)
returns table (id uuid, user_id uuid, name text, role text, status text, share_until date)
language sql stable security definer set search_path = '' as $$
  select p.id, p.user_id, coalesce(p.person_name, horsegpt.display_name(p.user_id), 'A member'), p.role, p.status, p.share_until
    from horsegpt.trip_people p where p.trip_id = p_trip and (horsegpt.trip_hand(p_trip) or horsegpt.trip_role(p_trip) = 'team') order by p.created_at;
$$;

revoke all on function horsegpt.guard_trip_rows(), horsegpt.guard_packing_lists(), horsegpt._trip_tell(uuid, text, text, text) from public, anon, authenticated;
revoke all on function horsegpt.trip_role(uuid), horsegpt.trip_hand(uuid), horsegpt.trip_person_add(uuid, uuid, text, text, date), horsegpt.trip_person_answer(uuid, boolean), horsegpt.trip_person_drop(uuid),
  horsegpt.trip_update_add(uuid, text, text, double precision, double precision), horsegpt.trip_horse_mark(uuid, text), horsegpt.trip_own_horse_mark(uuid, uuid, text), horsegpt.trip_stop_reached(uuid, boolean), horsegpt.trips_shared_with_me(), horsegpt.trip_shared(uuid),
  horsegpt.trip_updates_list(uuid), horsegpt.trip_people_list(uuid) from public, anon;
grant execute on function horsegpt.trip_role(uuid), horsegpt.trip_hand(uuid), horsegpt.trip_person_add(uuid, uuid, text, text, date), horsegpt.trip_person_answer(uuid, boolean), horsegpt.trip_person_drop(uuid),
  horsegpt.trip_update_add(uuid, text, text, double precision, double precision), horsegpt.trip_horse_mark(uuid, text), horsegpt.trip_own_horse_mark(uuid, uuid, text), horsegpt.trip_stop_reached(uuid, boolean), horsegpt.trips_shared_with_me(), horsegpt.trip_shared(uuid),
  horsegpt.trip_updates_list(uuid), horsegpt.trip_people_list(uuid) to authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('trip_people', 'id', '{id}', 'team_role', 'trip_person', null, null, 'user_id', 'belongs_to', true, true, 'A person on a trip, made a node when first looked up'),
  ('trip_horses', 'id', '{id}', 'herd_or_lot', 'trip_horse', null, null, 'owner_user', 'belongs_to', true, true, 'A horse on a trip, made a node when first looked up'),
  ('trip_stops', 'id', '{id}', 'place_venue', 'trip_stop', null, null, null, 'belongs_to', true, true, 'A stop on a trip, made a node when first looked up'),
  ('trip_updates', 'id', '{id}', 'task_schedule_trip', 'trip_update', null, null, 'user_id', 'posted_by', true, true, 'A check-in from a trip, made a node when first looked up'),
  ('packing_lists', 'id', '{id}', 'task_schedule_trip', 'packing_list', null, null, 'owner_id', 'owned_by', true, true, 'A saved packing list, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger trip_people_node after delete on horsegpt.trip_people for each row execute function core.sync_node_trigger();
create trigger trip_horses_node after delete on horsegpt.trip_horses for each row execute function core.sync_node_trigger();
create trigger trip_stops_node after delete on horsegpt.trip_stops for each row execute function core.sync_node_trigger();
create trigger trip_updates_node after delete on horsegpt.trip_updates for each row execute function core.sync_node_trigger();
create trigger packing_lists_node after delete on horsegpt.packing_lists for each row execute function core.sync_node_trigger();

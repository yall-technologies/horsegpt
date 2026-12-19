-- Messages (BarnLine) change file M10 for build package W21: location pin, live location and Check In (BarnLine spec
-- v2, screen M19, DB change M10).
--   1. horsegpt_lockbox.dm_locations (one per message: pin, or live until expires_at; stopped early ends it at once) and
--      dm_location_points (live points; deleted when the share ends, so nothing is kept past expires_at).
--   2. horsegpt_lockbox.checkins: I name one contact I can message (or my linked parent or teen) and a time; if I don't
--      tap "I'm OK" by then plus the grace minutes, the server alerts that contact once with my last known spot, even
--      when my phone has no signal. Only I and that contact can read it.
--   3. Functions: dm_location_share, dm_location_update, dm_location_stop, dm_locations_for; checkin_start,
--      checkin_ping, checkin_close (I'm OK or cancel), checkin_view, checkins_mine; service-only checkins_run and
--      dm_locations_run (called by the app's every-minute job).
--   Settings rows: messages_live_location_choices ("15,60,480" minutes), messages_checkin_grace_minutes (15).
--   Switches: messages_location_on, messages_live_location_on, messages_checkin_on.
-- Undo: undo/UNDO_20261219122000_horsegpt_messages_location_checkin.sql.
-- Touches horsegpt and horsegpt_lockbox only. Nothing in mail, fleet_ops or yalls_id.

create table if not exists horsegpt_lockbox.dm_locations (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references horsegpt_lockbox.dm_messages (id) on delete cascade,
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  kind text not null check (kind in ('pin', 'live')),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  label text check (label is null or char_length(label) <= 200),
  expires_at timestamptz,
  updated_at timestamptz not null default now());
create table if not exists horsegpt_lockbox.dm_location_points (
  id bigint generated always as identity primary key,
  location_id uuid not null references horsegpt_lockbox.dm_locations (id) on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  at timestamptz not null default now());
create index if not exists dm_location_points_loc on horsegpt_lockbox.dm_location_points (location_id, at);
create index if not exists dm_locations_live on horsegpt_lockbox.dm_locations (expires_at) where kind = 'live';

create table if not exists horsegpt_lockbox.checkins (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  contact_link uuid not null references horsegpt_lockbox.links (link_id) on delete cascade,
  mode text not null default 'timer' check (mode in ('timer', 'destination')),
  destination text check (destination is null or char_length(destination) <= 200),
  due_at timestamptz not null,
  grace_minutes integer not null check (grace_minutes between 0 and 1440),
  status text not null default 'active' check (status in ('active', 'ok', 'alerted', 'cancelled')),
  last_lat double precision check (last_lat between -90 and 90),
  last_lng double precision check (last_lng between -180 and 180),
  last_at timestamptz,
  created_at timestamptz not null default now(),
  closed_at timestamptz);
create index if not exists checkins_due on horsegpt_lockbox.checkins (due_at) where status = 'active';

alter table horsegpt_lockbox.dm_locations enable row level security;
alter table horsegpt_lockbox.dm_location_points enable row level security;
alter table horsegpt_lockbox.checkins enable row level security;
revoke all on horsegpt_lockbox.dm_locations, horsegpt_lockbox.dm_location_points, horsegpt_lockbox.checkins
  from public, anon, authenticated;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('messages_checkin_grace_minutes', '15'::jsonb, false, true, 'Minutes after a Check In is due before the contact is alerted.',
   'integer', 0, 1440, false, 'Check In grace', 'Messages', 'minutes')
on conflict (key) do nothing;
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, nullable, label, category) values
  ('messages_live_location_choices', '"15,60,480"'::jsonb, false, true,
   'How long members can share live location, in minutes, separated by commas (5 to 1440 each).',
   'text', false, 'Live location choices', 'Messages')
on conflict (key) do nothing;

insert into horsegpt.feature_switches (key, enabled, members_can_read, note) values
  ('messages_location_on', true, true, 'Messages: off hides "Share location". Shared pins stay readable.'),
  ('messages_live_location_on', true, true, 'Messages: off hides live location. Live shares already running end at their time.'),
  ('messages_checkin_on', true, true, 'Messages: off hides Check In. Check Ins already running still alert.')
on conflict (key) do nothing;

-- Location in a conversation.
create function horsegpt.dm_location_share(p_thread uuid, p_lat double precision, p_lng double precision,
                                           p_label text default null, p_minutes integer default null,
                                           p_client_id uuid default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_msg uuid; v_choices int[];
begin
  if p_minutes is not null then
    v_choices := array(select x::int from unnest(string_to_array(replace(coalesce((select s.value #>> '{}'
                   from horsegpt.system_settings s where s.key = 'messages_live_location_choices'), ''), ' ', ''), ',')) x
                   where x ~ '^[0-9]+$' and x::int between 5 and 1440);
    if not (p_minutes = any (v_choices)) then raise exception 'HG_BAD_TIME: pick one of the offered times' using errcode = '22023'; end if;
  end if;
  v_msg := horsegpt.dm_send_ex(p_thread, case when p_minutes is null then 'Shared a location' else 'Sharing live location' end,
                               '[]'::jsonb, null, p_client_id);
  insert into horsegpt_lockbox.dm_locations (message_id, link_id, kind, lat, lng, label, expires_at)
  values (v_msg, horsegpt_lockbox.my_link(), case when p_minutes is null then 'pin' else 'live' end, p_lat, p_lng,
          nullif(btrim(coalesce(p_label, '')), ''), case when p_minutes is not null then now() + make_interval(mins => p_minutes) end)
  on conflict (message_id) do nothing;
  return v_msg;
end $$;
alter function horsegpt.dm_location_share(uuid, double precision, double precision, text, integer, uuid) owner to postgres;
revoke all on function horsegpt.dm_location_share(uuid, double precision, double precision, text, integer, uuid) from public, anon;
grant execute on function horsegpt.dm_location_share(uuid, double precision, double precision, text, integer, uuid) to authenticated, service_role;

create function horsegpt.dm_location_update(p_message uuid, p_lat double precision, p_lng double precision) returns boolean
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update horsegpt_lockbox.dm_locations set lat = p_lat, lng = p_lng, updated_at = now()
   where message_id = p_message and link_id = horsegpt_lockbox.my_link() and kind = 'live' and expires_at > now()
  returning id into v_id;
  if v_id is null then return false; end if;
  insert into horsegpt_lockbox.dm_location_points (location_id, lat, lng) values (v_id, p_lat, p_lng);
  return true;
end $$;
alter function horsegpt.dm_location_update(uuid, double precision, double precision) owner to postgres;
revoke all on function horsegpt.dm_location_update(uuid, double precision, double precision) from public, anon;
grant execute on function horsegpt.dm_location_update(uuid, double precision, double precision) to authenticated, service_role;

-- Stop now: the share ends and its points are deleted at once.
create function horsegpt.dm_location_stop(p_message uuid) returns void
  language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update horsegpt_lockbox.dm_locations set expires_at = now(), lat = null, lng = null, updated_at = now()
   where message_id = p_message and link_id = horsegpt_lockbox.my_link() and kind = 'live'
  returning id into v_id;
  if v_id is null then raise exception 'Not found' using errcode = '42501'; end if;
  delete from horsegpt_lockbox.dm_location_points where location_id = v_id;
end $$;
alter function horsegpt.dm_location_stop(uuid) owner to postgres;
revoke all on function horsegpt.dm_location_stop(uuid) from public, anon;
grant execute on function horsegpt.dm_location_stop(uuid) to authenticated, service_role;

create function horsegpt.dm_locations_for(p_ids uuid[])
  returns table (message_id uuid, kind text, lat double precision, lng double precision, label text, expires_at timestamptz,
                 live boolean, mine boolean, updated_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select l.message_id, l.kind, l.lat, l.lng, l.label, l.expires_at, l.kind = 'live' and l.expires_at > now(),
         l.link_id = horsegpt_lockbox.my_link(), l.updated_at
  from horsegpt_lockbox.dm_locations l
  where l.message_id = any (p_ids[1:200]) and horsegpt.dm_message_ok(l.message_id) is not null;
$$;
alter function horsegpt.dm_locations_for(uuid[]) owner to postgres;
revoke all on function horsegpt.dm_locations_for(uuid[]) from public, anon;
grant execute on function horsegpt.dm_locations_for(uuid[]) to authenticated, service_role;

-- Check In.
create function horsegpt.checkin_start(p_contact uuid, p_due_at timestamptz, p_mode text default 'timer',
                                       p_destination text default null) returns uuid
  language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := horsegpt_lockbox.my_link(); v_contact uuid := (select l.link_id from horsegpt_lockbox.links l where l.user_id = p_contact);
        v_id uuid;
begin
  if v_me is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if v_contact is null or horsegpt.dm_can_message(p_contact) <> 'ok' then
    raise exception 'HG_BAD_CONTACT: pick someone you can message' using errcode = '42501';
  end if;
  if p_due_at is null or p_due_at <= now() then raise exception 'HG_PAST: pick a time that has not passed yet' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.checkins (link_id, contact_link, mode, destination, due_at, grace_minutes)
  values (v_me, v_contact, coalesce(p_mode, 'timer'), nullif(btrim(coalesce(p_destination, '')), ''), p_due_at,
          horsegpt.setting_int('messages_checkin_grace_minutes'))
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.checkin_start(uuid, timestamptz, text, text) owner to postgres;
revoke all on function horsegpt.checkin_start(uuid, timestamptz, text, text) from public, anon;
grant execute on function horsegpt.checkin_start(uuid, timestamptz, text, text) to authenticated, service_role;

create function horsegpt.checkin_ping(p_id uuid, p_lat double precision, p_lng double precision) returns void
  language plpgsql security definer set search_path = ''
as $$
begin
  update horsegpt_lockbox.checkins set last_lat = p_lat, last_lng = p_lng, last_at = now()
   where id = p_id and link_id = horsegpt_lockbox.my_link() and status = 'active';
end $$;
alter function horsegpt.checkin_ping(uuid, double precision, double precision) owner to postgres;
revoke all on function horsegpt.checkin_ping(uuid, double precision, double precision) from public, anon;
grant execute on function horsegpt.checkin_ping(uuid, double precision, double precision) to authenticated, service_role;

-- I'm OK, or cancel. Either closes it; an alert already sent is followed by an "OK now" alert.
create function horsegpt.checkin_close(p_id uuid, p_ok boolean) returns void
  language plpgsql security definer set search_path = ''
as $$
declare c record;
begin
  select k.status, horsegpt.user_of_link(k.contact_link) contact into c from horsegpt_lockbox.checkins k
  where k.id = p_id and k.link_id = horsegpt_lockbox.my_link() and k.status in ('active', 'alerted');
  if c.status is null then raise exception 'Not found' using errcode = '42501'; end if;
  update horsegpt_lockbox.checkins set status = case when p_ok then 'ok' else 'cancelled' end, closed_at = now() where id = p_id;
  if c.status = 'alerted' then
    perform horsegpt.notify(c.contact, 'messages', 'checkin_ok', 'Check In: they are OK now', null,
                            '/messages/checkin/' || p_id, (select auth.uid()), 'checkin', p_id);
  end if;
end $$;
alter function horsegpt.checkin_close(uuid, boolean) owner to postgres;
revoke all on function horsegpt.checkin_close(uuid, boolean) from public, anon;
grant execute on function horsegpt.checkin_close(uuid, boolean) to authenticated, service_role;

create function horsegpt.checkin_view(p_id uuid)
  returns table (id uuid, mine boolean, member_name text, contact_name text, mode text, destination text, due_at timestamptz,
                 status text, last_lat double precision, last_lng double precision, last_at timestamptz)
  language sql stable security definer set search_path = ''
as $$
  select k.id, k.link_id = horsegpt_lockbox.my_link(), horsegpt.safe_name(horsegpt.user_of_link(k.link_id)),
         horsegpt.safe_name(horsegpt.user_of_link(k.contact_link)), k.mode, k.destination, k.due_at, k.status,
         case when k.link_id = horsegpt_lockbox.my_link() or k.status = 'alerted' then k.last_lat end,
         case when k.link_id = horsegpt_lockbox.my_link() or k.status = 'alerted' then k.last_lng end,
         k.last_at
  from horsegpt_lockbox.checkins k
  where k.id = p_id and horsegpt_lockbox.my_link() in (k.link_id, k.contact_link);
$$;
alter function horsegpt.checkin_view(uuid) owner to postgres;
revoke all on function horsegpt.checkin_view(uuid) from public, anon;
grant execute on function horsegpt.checkin_view(uuid) to authenticated, service_role;

create function horsegpt.checkins_mine()
  returns table (id uuid, contact_name text, mode text, destination text, due_at timestamptz, status text)
  language sql stable security definer set search_path = ''
as $$
  select k.id, horsegpt.safe_name(horsegpt.user_of_link(k.contact_link)), k.mode, k.destination, k.due_at, k.status
  from horsegpt_lockbox.checkins k
  where k.link_id = horsegpt_lockbox.my_link() and k.status in ('active', 'alerted')
  order by k.due_at;
$$;
alter function horsegpt.checkins_mine() owner to postgres;
revoke all on function horsegpt.checkins_mine() from public, anon;
grant execute on function horsegpt.checkins_mine() to authenticated, service_role;

-- The job: alert each missed Check In once; end live shares whose time is up (points deleted).
create function horsegpt.checkins_run(p_limit integer default 500) returns integer
  language plpgsql security definer set search_path = ''
as $$
declare r record; v_n int := 0;
begin
  for r in select k.id, horsegpt.user_of_link(k.contact_link) contact, horsegpt.user_of_link(k.link_id) member
           from horsegpt_lockbox.checkins k
           where k.status = 'active' and k.due_at + make_interval(mins => k.grace_minutes) <= now()
           order by k.due_at limit greatest(1, least(coalesce(p_limit, 500), 2000))
           for update of k skip locked loop
    update horsegpt_lockbox.checkins set status = 'alerted' where id = r.id;
    perform horsegpt.notify(r.contact, 'messages', 'checkin_missed', 'Missed Check In: see their last known spot', null,
                            '/messages/checkin/' || r.id, r.member, 'checkin', r.id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
alter function horsegpt.checkins_run(integer) owner to postgres;
revoke all on function horsegpt.checkins_run(integer) from public, anon, authenticated;
grant execute on function horsegpt.checkins_run(integer) to service_role;

create function horsegpt.dm_locations_run() returns integer
  language plpgsql security definer set search_path = ''
as $$
declare v_n int;
begin
  delete from horsegpt_lockbox.dm_location_points p using horsegpt_lockbox.dm_locations l
   where p.location_id = l.id and l.kind = 'live' and l.expires_at <= now();
  update horsegpt_lockbox.dm_locations set lat = null, lng = null
   where kind = 'live' and expires_at <= now() and lat is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
alter function horsegpt.dm_locations_run() owner to postgres;
revoke all on function horsegpt.dm_locations_run() from public, anon, authenticated;
grant execute on function horsegpt.dm_locations_run() to service_role;

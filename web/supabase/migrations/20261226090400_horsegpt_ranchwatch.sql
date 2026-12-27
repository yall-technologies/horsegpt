-- RanchWatch: tanks, fences, gates, power, fuel and cameras, their readings, and one alert list that opens and closes itself.

create table horsegpt.ranchwatch_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  parcel_id uuid references horsegpt.acrebook_parcels(id) on delete set null,
  camera_id uuid references horsegpt.barn_cameras(id) on delete set null,
  kind text not null default 'water_tank' check (kind in ('water_tank', 'fence', 'gate', 'solar', 'battery', 'generator', 'trail_camera', 'fuel_tank', 'weather_station', 'freezer', 'other')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  unit text check (char_length(unit) <= 20),
  low_at numeric,
  high_at numeric,
  quiet_hours integer check (quiet_hours between 1 and 8760),
  state_wanted text check (state_wanted in ('open', 'shut', 'on', 'off')),
  holds numeric check (holds between 0 and 100000000),
  supplier text check (char_length(supplier) <= 160),
  supplier_phone text check (char_length(supplier_phone) <= 40),
  lat numeric check (lat between -90 and 90),
  lng numeric check (lng between -180 and 180),
  notes text check (char_length(notes) <= 1000),
  last_value numeric,
  last_state text,
  last_at timestamptz,
  key_hash text unique,
  key_made_at timestamptz,
  status text not null default 'active' check (status in ('active', 'retired')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ranchwatch_devices_owner_idx on horsegpt.ranchwatch_devices (owner_id);

create index ranchwatch_devices_farm_id_idx on horsegpt.ranchwatch_devices (farm_id);

create index ranchwatch_devices_parcel_id_idx on horsegpt.ranchwatch_devices (parcel_id);

create index ranchwatch_devices_camera_id_idx on horsegpt.ranchwatch_devices (camera_id);

alter table horsegpt.ranchwatch_devices enable row level security;
alter table horsegpt.ranchwatch_devices force row level security;

create policy ranchwatch_devices_see on horsegpt.ranchwatch_devices for select to authenticated using (horsegpt.land_can(owner_id, farm_id, 'team'));

create policy ranchwatch_devices_add on horsegpt.ranchwatch_devices for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy ranchwatch_devices_change on horsegpt.ranchwatch_devices for update to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit')) with check (horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy ranchwatch_devices_remove on horsegpt.ranchwatch_devices for delete to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit'));

revoke all on horsegpt.ranchwatch_devices from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ranchwatch_devices to authenticated;
grant all on horsegpt.ranchwatch_devices to service_role;

create trigger ranchwatch_devices_guard before insert or update on horsegpt.ranchwatch_devices for each row execute function horsegpt.land_row_guard('ranchwatch_rows_per_day');

create trigger ranchwatch_devices_node after delete on horsegpt.ranchwatch_devices for each row execute function core.sync_node_trigger();

-- A gadget key is stored only as a fingerprint, and only its own door can set it.
revoke select, insert, update on horsegpt.ranchwatch_devices from authenticated;

grant select (id, owner_id, farm_id, parcel_id, camera_id, kind, name, unit, low_at, high_at, quiet_hours, state_wanted, holds, supplier, supplier_phone, lat, lng, notes, last_value, last_state, last_at, key_made_at, status, created_at, updated_at) on horsegpt.ranchwatch_devices to authenticated;
grant insert (farm_id, parcel_id, camera_id, kind, name, unit, low_at, high_at, quiet_hours, state_wanted, holds, supplier, supplier_phone, lat, lng, notes, status), update (farm_id, parcel_id, camera_id, kind, name, unit, low_at, high_at, quiet_hours, state_wanted, holds, supplier, supplier_phone, lat, lng, notes, status) on horsegpt.ranchwatch_devices to authenticated;

create function horsegpt.ranch_can(p_device uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.ranchwatch_devices d where d.id = p_device and horsegpt.land_can(d.owner_id, d.farm_id, p_need));
$$;
revoke all on function horsegpt.ranch_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ranch_can(uuid, text) to authenticated, service_role;

create table horsegpt.ranchwatch_readings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id uuid not null references horsegpt.ranchwatch_devices(id) on delete cascade,
  value numeric,
  state text check (state in ('open', 'shut', 'on', 'off')),
  read_at timestamptz not null default now() check (read_at <= now() + interval '5 minutes'),
  came_from text not null default 'hand' check (came_from in ('hand', 'gadget')),
  note text check (char_length(note) <= 300),
  check (value is not null or state is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ranchwatch_readings_owner_idx on horsegpt.ranchwatch_readings (owner_id);

create index ranchwatch_readings_device_id_idx on horsegpt.ranchwatch_readings (device_id);

alter table horsegpt.ranchwatch_readings enable row level security;
alter table horsegpt.ranchwatch_readings force row level security;

create policy ranchwatch_readings_see on horsegpt.ranchwatch_readings for select to authenticated using (horsegpt.ranch_can(device_id, 'team'));

create policy ranchwatch_readings_add on horsegpt.ranchwatch_readings for insert to authenticated with check (owner_id = (select auth.uid()) and came_from = 'hand' and horsegpt.ranch_can(device_id, 'team'));

create policy ranchwatch_readings_remove on horsegpt.ranchwatch_readings for delete to authenticated using (horsegpt.ranch_can(device_id, 'edit'));

revoke all on horsegpt.ranchwatch_readings from public, anon, authenticated;
grant select, insert, delete on horsegpt.ranchwatch_readings to authenticated;
grant all on horsegpt.ranchwatch_readings to service_role;

create trigger ranchwatch_readings_guard before insert or update on horsegpt.ranchwatch_readings for each row execute function horsegpt.land_row_guard('ranchwatch_readings_per_day');

create trigger ranchwatch_readings_node after delete on horsegpt.ranchwatch_readings for each row execute function core.sync_node_trigger();

create index ranchwatch_readings_when_idx on horsegpt.ranchwatch_readings (device_id, read_at desc);

alter table horsegpt.ranchwatch_alerts add column farm_id uuid references horsegpt.profiles(id) on delete set null;

create index ranchwatch_alerts_farm_id_idx on horsegpt.ranchwatch_alerts (farm_id);

alter table horsegpt.ranchwatch_alerts add column device_id uuid references horsegpt.ranchwatch_devices(id) on delete cascade;

create index ranchwatch_alerts_device_id_idx on horsegpt.ranchwatch_alerts (device_id);

alter table horsegpt.ranchwatch_alerts add column kind text not null default 'note' check (kind in ('low', 'high', 'state', 'quiet', 'note'));

alter table horsegpt.ranchwatch_alerts add column value numeric;

alter table horsegpt.ranchwatch_alerts add column assigned_to uuid references auth.users(id) on delete set null;

create index ranchwatch_alerts_assigned_to_idx on horsegpt.ranchwatch_alerts (assigned_to);

alter table horsegpt.ranchwatch_alerts add column handled_at timestamptz;

alter table horsegpt.ranchwatch_alerts add column handled_by uuid references auth.users(id) on delete set null;

create index ranchwatch_alerts_handled_by_idx on horsegpt.ranchwatch_alerts (handled_by);

alter table horsegpt.ranchwatch_alerts add column handled_note text check (char_length(handled_note) <= 500);

alter table horsegpt.ranchwatch_alerts add column updated_at timestamptz not null default now();

create trigger ranchwatch_alerts_guard before insert or update on horsegpt.ranchwatch_alerts for each row when (new.device_id is null) execute function horsegpt.land_row_guard('ranchwatch_rows_per_day');

-- An alert about a device always has the device's owner and farm, whoever's reading opened it.

create function horsegpt.ranch_alert_guard() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  new.updated_at := now();
  select d.owner_id, d.farm_id into strict new.owner_id, new.farm_id from horsegpt.ranchwatch_devices d where d.id = new.device_id;
  return new;
end;
$$;
revoke all on function horsegpt.ranch_alert_guard() from public, anon, authenticated;

create trigger ranchwatch_alerts_device before insert or update on horsegpt.ranchwatch_alerts for each row when (new.device_id is not null) execute function horsegpt.ranch_alert_guard();

create function horsegpt.ranch_device_moved() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.ranchwatch_alerts set assigned_to = null where device_id = new.id;
  return null;
end;
$$;
revoke all on function horsegpt.ranch_device_moved() from public, anon, authenticated;

create trigger ranchwatch_devices_moved after update of farm_id on horsegpt.ranchwatch_devices for each row when (new.farm_id is distinct from old.farm_id) execute function horsegpt.ranch_device_moved();

create policy ranchwatch_alerts_farm_see on horsegpt.ranchwatch_alerts for select to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team'));

create policy ranchwatch_alerts_farm_change on horsegpt.ranchwatch_alerts for update to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team')) with check (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team'));

create function horsegpt.ranch_alert_open(p_device uuid, p_kind text, p_title text, p_value numeric) returns void language plpgsql volatile security definer set search_path = '' as $$
declare d horsegpt.ranchwatch_devices; v_id uuid;
begin
  if exists (select 1 from horsegpt.ranchwatch_alerts x where x.device_id = p_device and x.kind = p_kind and x.status = 'open') then return; end if;
  select * into d from horsegpt.ranchwatch_devices where id = p_device;
  insert into horsegpt.ranchwatch_alerts (owner_id, farm_id, device_id, kind, title, value) values (d.owner_id, d.farm_id, d.id, p_kind, left(p_title, 200), p_value) returning id into v_id;
  perform horsegpt.notify(d.owner_id, 'calendar', 'ranch_alert', p_title, 'Open RanchWatch to see it or hand it to someone.', '/ranch/watch', null, 'ranchwatch_alerts', v_id);
end;
$$;
revoke all on function horsegpt.ranch_alert_open(uuid, text, text, numeric) from public, anon, authenticated;

-- Every reading updates its device. One outside the limits opens an alert; one back inside closes it with a note.

create function horsegpt.ranch_reading_took() returns trigger language plpgsql volatile security definer set search_path = '' as $$
declare d horsegpt.ranchwatch_devices; v_num text := trim(to_char(new.value, 'FM999999990.##'), '.');
begin
  select * into d from horsegpt.ranchwatch_devices where id = new.device_id for update;
  if d.last_at is not null and new.read_at < d.last_at then return null; end if;
  update horsegpt.ranchwatch_devices set last_value = coalesce(new.value, last_value), last_state = coalesce(new.state, last_state), last_at = new.read_at where id = d.id;
  if new.value is not null then
    if new.value <= d.low_at then perform horsegpt.ranch_alert_open(d.id, 'low', d.name || ' is low: ' || v_num || coalesce(' ' || d.unit, ''), new.value); end if;
    if new.value >= d.high_at then perform horsegpt.ranch_alert_open(d.id, 'high', d.name || ' is high: ' || v_num || coalesce(' ' || d.unit, ''), new.value); end if;
  end if;
  if new.state is not null and new.state <> d.state_wanted then perform horsegpt.ranch_alert_open(d.id, 'state', d.name || ' is ' || new.state, null); end if;
  update horsegpt.ranchwatch_alerts set status = 'acked', handled_at = now(), handled_note = 'A new reading is back to normal.'
   where device_id = d.id and status = 'open' and ((kind = 'low' and new.value > d.low_at) or (kind = 'high' and new.value < d.high_at) or (kind = 'state' and new.state = d.state_wanted) or kind = 'quiet');
  return null;
end;
$$;
revoke all on function horsegpt.ranch_reading_took() from public, anon, authenticated;

create trigger ranchwatch_readings_took after insert on horsegpt.ranchwatch_readings for each row execute function horsegpt.ranch_reading_took();

-- A reading taken away as a mistake: the device goes back to the newest one left.

create function horsegpt.ranch_reading_gone() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.ranchwatch_devices d set
    last_value = (select r.value from horsegpt.ranchwatch_readings r where r.device_id = d.id and r.value is not null order by r.read_at desc limit 1),
    last_state = (select r.state from horsegpt.ranchwatch_readings r where r.device_id = d.id and r.state is not null order by r.read_at desc limit 1),
    last_at = (select max(r.read_at) from horsegpt.ranchwatch_readings r where r.device_id = d.id)
   where d.id = old.device_id;
  return null;
end;
$$;
revoke all on function horsegpt.ranch_reading_gone() from public, anon, authenticated;

create trigger ranchwatch_readings_gone after delete on horsegpt.ranchwatch_readings for each row execute function horsegpt.ranch_reading_gone();

-- Opens an alert for each device the member can see that has been silent longer than it should, once for each silence. Runs when the page opens.

create function horsegpt.ranch_quiet_check() returns integer language plpgsql volatile security definer set search_path = '' as $$
declare d record; v_n integer := 0;
begin
  if not horsegpt.is_member() then return 0; end if;
  for d in select x.id, x.name, x.last_at from horsegpt.ranchwatch_devices x where x.status = 'active' and x.quiet_hours is not null and x.last_at < now() - make_interval(hours => x.quiet_hours) and horsegpt.land_can(x.owner_id, x.farm_id, 'team')
    and not exists (select 1 from horsegpt.ranchwatch_alerts a where a.device_id = x.id and a.kind = 'quiet' and a.created_at > x.last_at) loop
    perform horsegpt.ranch_alert_open(d.id, 'quiet', d.name || ' has gone quiet', null); v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function horsegpt.ranch_quiet_check() from public, anon, authenticated;
grant execute on function horsegpt.ranch_quiet_check() to authenticated, service_role;

-- The same look at every member's devices, so their owners are told without opening the page. Only the timed job calls it, a set number at a time and the longest silent first.

create function horsegpt.ranch_quiet_run() returns integer language plpgsql volatile security definer set search_path = '' as $$
declare d record; v_n integer := 0;
begin
  if not horsegpt.flag_on('ranch_quiet_timer') or not horsegpt.flag_on('app_ranchwatch') then return 0; end if;
  for d in select x.id, x.name from horsegpt.ranchwatch_devices x where x.status = 'active' and x.quiet_hours is not null and x.last_at < now() - make_interval(hours => x.quiet_hours) and horsegpt.account_active(x.owner_id)
    and not exists (select 1 from horsegpt.ranchwatch_alerts a where a.device_id = x.id and a.kind = 'quiet' and a.created_at > x.last_at) order by x.last_at limit horsegpt.setting_int('ranchwatch_quiet_batch') for update of x skip locked loop
    perform horsegpt.ranch_alert_open(d.id, 'quiet', d.name || ' has gone quiet', null); v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function horsegpt.ranch_quiet_run() from public, anon, authenticated;
grant execute on function horsegpt.ranch_quiet_run() to service_role;

create function horsegpt.ranch_alert_handle(p_alert uuid, p_note text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.ranchwatch_alerts set status = 'acked', handled_at = now(), handled_by = (select auth.uid()), handled_note = nullif(left(btrim(p_note), 500), '')
   where id = p_alert and status = 'open' and horsegpt.land_can(owner_id, farm_id, 'team');
  if not found then raise exception 'HG_NOT_FOUND: alert' using errcode = '22023'; end if;
end;
$$;
revoke all on function horsegpt.ranch_alert_handle(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ranch_alert_handle(uuid, text) to authenticated, service_role;

-- Hands an alert to someone on the farm team, or takes it back.

create function horsegpt.ranch_alert_give(p_alert uuid, p_to uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare x horsegpt.ranchwatch_alerts;
begin
  select * into x from horsegpt.ranchwatch_alerts where id = p_alert and status = 'open';
  if not found or not horsegpt.land_can(x.owner_id, x.farm_id, 'team') then raise exception 'HG_NOT_FOUND: alert' using errcode = '22023'; end if;
  if p_to is not null and p_to <> x.owner_id and not horsegpt._barn_access(p_to, x.farm_id, 'team') then raise exception 'HG_NOT_YOURS: pick someone on this farm' using errcode = '42501'; end if;
  update horsegpt.ranchwatch_alerts set assigned_to = p_to where id = x.id;
  perform horsegpt.notify(p_to, 'calendar', 'ranch_alert_yours', x.title, horsegpt.display_name((select auth.uid())) || ' asked you to look at this.', '/ranch/watch', (select auth.uid()), 'ranchwatch_alerts', x.id);
end;
$$;
revoke all on function horsegpt.ranch_alert_give(uuid, uuid) from public, anon, authenticated;
grant execute on function horsegpt.ranch_alert_give(uuid, uuid) to authenticated, service_role;

create function horsegpt.ranch_gadget_key(p_device uuid, p_hash text) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_hash is not null and p_hash !~ '^[0-9a-f]{64}$' then raise exception 'HG_BAD_VALUE: key' using errcode = '22023'; end if;
  update horsegpt.ranchwatch_devices set key_hash = p_hash, key_made_at = case when p_hash is null then null else now() end where id = p_device and horsegpt.land_can(owner_id, farm_id, 'manage');
  if not found then raise exception 'HG_NOT_FOUND: device' using errcode = '22023'; end if;
end;
$$;
revoke all on function horsegpt.ranch_gadget_key(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ranch_gadget_key(uuid, text) to authenticated, service_role;

-- The door for a member own gadget. Only the server calls it, with the fingerprint of the key the gadget sent.

create function horsegpt.ranch_gadget_post(p_hash text, p_value numeric, p_state text) returns text language plpgsql volatile security definer set search_path = '' as $$
declare d horsegpt.ranchwatch_devices; v_max integer := horsegpt.setting_int('ranchwatch_gadget_per_hour');
begin
  if not horsegpt.flag_on('ranch_gadget_posts') then return 'off'; end if;
  -- Holds the device while it counts, so posts that arrive together can't slip past the hourly limit.
  select * into d from horsegpt.ranchwatch_devices where key_hash = p_hash and status = 'active' for update;
  if not found then return 'no_key'; end if;
  if v_max is null or (select count(*) from horsegpt.ranchwatch_readings r where r.device_id = d.id and r.created_at > now() - interval '1 hour') >= v_max then return 'slow_down'; end if;
  insert into horsegpt.ranchwatch_readings (owner_id, device_id, value, state, came_from) values (d.owner_id, d.id, p_value, p_state, 'gadget');
  return 'saved';
end;
$$;
revoke all on function horsegpt.ranch_gadget_post(text, numeric, text) from public, anon, authenticated;
grant execute on function horsegpt.ranch_gadget_post(text, numeric, text) to service_role;

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('ranchwatch_rows_per_day', '200', false, false, 'Counts devices and alerts typed by hand.', 'integer', 1, 10000, null, false, 'Devices and alerts a member can add in a day', 'RanchWatch', 'rows'),
  ('ranchwatch_readings_per_day', '500', false, false, 'Readings a gadget sends have their own limit.', 'integer', 1, 100000, null, false, 'Readings a member can type in a day', 'RanchWatch', 'readings'),
  ('ranchwatch_gadget_per_hour', '60', false, false, 'More than this are refused until the hour passes.', 'integer', 1, 3600, null, false, 'Readings one gadget can send in an hour', 'RanchWatch', 'readings'),
  ('ranchwatch_quiet_batch', '500', false, false, 'The rest wait for the next run.', 'integer', 1, 10000, null, false, 'Quiet devices the timed job tells about in one run', 'RanchWatch', 'devices'),
  ('ranchwatch_shown', '60', false, false, 'The newest ones, on the device page and its line.', 'integer', 10, 1000, null, false, 'Readings shown for one device', 'RanchWatch', 'readings'),
  ('ranchwatch_fence_volts', '3000', false, false, 'A starting point. The member sets their own for their stock and fence.', 'integer', 100, 20000, null, false, 'Low voltage filled in for a new fence', 'RanchWatch', 'volts'),
  ('ranchwatch_tank_low_pct', '25', false, false, 'Share of the tank left when it counts as low.', 'integer', 1, 99, null, false, 'Low level filled in for a new tank', 'RanchWatch', '%')
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'ranchwatch', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('ranchwatch_rows_per_day', 'ranchwatch_readings_per_day', 'ranchwatch_gadget_per_hour', 'ranchwatch_quiet_batch', 'ranchwatch_shown', 'ranchwatch_fence_volts', 'ranchwatch_tank_low_pct');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('ranchwatch_devices', 'id', '{id}', 'device_sensor', 'ranch_device', null, 'name', 'owner_id', 'belongs_to', true, true, 'A tank, fence, gate, power source or other thing watched on a ranch'),
  ('ranchwatch_readings', 'id', '{id}', 'device_sensor', 'ranch_reading', null, null, 'owner_id', 'belongs_to', true, true, 'One reading of a ranch device')
  on conflict (home_table) do nothing;

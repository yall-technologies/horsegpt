-- Barn and trailer sensors: alerts kept through a lost signal come in later in their real order, and someone is told when a
-- sensor goes quiet, comes back or runs low on battery (SAAS-176, SAAS-178). Adds two tables, four settings, one job and
-- five functions. Changes no saved row. Undo: supabase/undo/UNDO_20261224197000_horsegpt_barn_sensors.sql
create table if not exists horsegpt.barn_sensors (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  watches text not null check (char_length(btrim(watches)) between 1 and 40),
  key_hash text not null unique,
  state text not null default 'new' check (state in ('new', 'ok', 'quiet')),
  battery_pct integer check (battery_pct between 0 and 100),
  battery_low boolean not null default false,
  last_seen_at timestamptz,
  quiet_since timestamptz,
  taken_by uuid references auth.users (id) on delete set null,
  crew_told_at timestamptz,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create table if not exists horsegpt.barn_sensor_alerts (
  id uuid primary key default gen_random_uuid(),
  sensor_id uuid not null references horsegpt.barn_sensors (id) on delete cascade,
  seq bigint not null check (seq >= 0),
  title text not null check (char_length(title) between 1 and 120),
  happened_at timestamptz not null,
  received_at timestamptz not null default now(),
  unique (sensor_id, seq)
);
create index if not exists barn_sensors_by on horsegpt.barn_sensors (created_by);
create index if not exists barn_sensors_barn on horsegpt.barn_sensors (barn_id);
create index if not exists barn_sensors_taken on horsegpt.barn_sensors (taken_by);
create index if not exists barn_sensors_watch on horsegpt.barn_sensors (state, last_seen_at) where removed_at is null;
create index if not exists barn_sensor_alerts_time on horsegpt.barn_sensor_alerts (sensor_id, happened_at desc, seq desc);
alter table horsegpt.barn_sensors enable row level security;
alter table horsegpt.barn_sensors force row level security;
alter table horsegpt.barn_sensor_alerts enable row level security;
alter table horsegpt.barn_sensor_alerts force row level security;
revoke all on horsegpt.barn_sensors, horsegpt.barn_sensor_alerts from public, anon, authenticated;
grant select (id, created_by, barn_id, name, watches, state, battery_pct, battery_low, last_seen_at, quiet_since, taken_by, created_at, removed_at)
  on horsegpt.barn_sensors to authenticated;
grant select on horsegpt.barn_sensor_alerts to authenticated;
drop policy if exists barn_sensors_select on horsegpt.barn_sensors;
create policy barn_sensors_select on horsegpt.barn_sensors for select to authenticated
  using (created_by = (select auth.uid()) or (barn_id is not null and horsegpt.barn_can(barn_id, 'team')));
drop policy if exists barn_sensor_alerts_select on horsegpt.barn_sensor_alerts;
create policy barn_sensor_alerts_select on horsegpt.barn_sensor_alerts for select to authenticated
  using (exists (select 1 from horsegpt.barn_sensors s where s.id = sensor_id));
comment on table horsegpt.barn_sensors is 'Sensors and hubs in a barn or trailer. Written only by the sensor functions; the key itself is never kept, only its hash.';
comment on table horsegpt.barn_sensor_alerts is 'What a sensor reported, by the time it happened. The device numbers its alerts, so one sent twice is kept once.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('sensor_quiet_minutes', '15'::jsonb, false, false, 'Minutes without a word from a barn sensor before the barn manager is told it went quiet.', 'integer', 2, 1440, null, false, 'Sensor quiet after', 'Barn sensors', 'minutes'),
  ('sensor_crew_minutes', '15'::jsonb, false, false, 'Minutes after that, if nobody has said they are on it, before the whole barn crew is told.', 'integer', 1, 1440, null, false, 'Tell the crew after', 'Barn sensors', 'minutes'),
  ('sensor_battery_low_pct', '20'::jsonb, false, false, 'A sensor battery at or under this percent sends one alert.', 'integer', 1, 90, null, false, 'Low battery at', 'Barn sensors', 'percent'),
  ('sensor_battery_ok_pct', '40'::jsonb, false, false, 'The battery has to come back over this percent before a new low battery alert can be sent.', 'integer', 2, 100, null, false, 'Battery fine again at', 'Barn sensors', 'percent')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'ranchwatch', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key like 'sensor\_%'
on conflict (key) do nothing;

-- Tells the person who added the sensor, the barn's owner and its managers; the whole crew when p_crew. Returns how many were told.
create or replace function horsegpt.sensor_tell(p_sensor uuid, p_crew boolean, p_kind text, p_title text, p_body text)
returns integer language plpgsql security definer set search_path = '' as $$
declare s horsegpt.barn_sensors; r record; v_note uuid; v_n integer := 0;
begin
  select * into s from horsegpt.barn_sensors x where x.id = p_sensor;
  for r in
    select s.created_by as who where s.barn_id is null or horsegpt._barn_access(s.created_by, s.barn_id, 'team')
    union select p.owner_id from horsegpt.profiles p where p.id = s.barn_id
    union select m.user_id from horsegpt.barn_members m
     where m.barn_id = s.barn_id and horsegpt._barn_access(m.user_id, s.barn_id, case when p_crew then 'team' else 'manage' end)
  loop
    v_note := horsegpt.notify(r.who, 'safety', p_kind, p_title, p_body, '/connect/cameras#sensors-h', null, 'barn_sensor', p_sensor);
    if v_note is not null then
      -- now() stands still inside one call; the real clock keeps several alerts in the order they are told.
      update horsegpt.notifications set created_at = clock_timestamp() where id = v_note;
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- A member adds a sensor and gets its key once.
create or replace function horsegpt.sensor_add(p_barn uuid, p_name text, p_watches text)
returns text language plpgsql security definer set search_path = '' as $$
declare v_key text := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_barn is not null and not horsegpt.barn_can(p_barn, 'manage') then
    raise exception 'HG_NOT_ALLOWED: only the barn owner or a manager can add a sensor' using errcode = '42501';
  end if;
  insert into horsegpt.barn_sensors (created_by, barn_id, name, watches, key_hash)
  values ((select auth.uid()), p_barn, btrim(p_name), btrim(p_watches), encode(extensions.digest(v_key, 'sha256'), 'hex'));
  return v_key;
end $$;

-- "I'm on it" (take) stops the crew alert; "remove" switches the key off and keeps the history.
create or replace function horsegpt.sensor_set(p_sensor uuid, p_do text)
returns void language plpgsql security definer set search_path = '' as $$
declare s horsegpt.barn_sensors; v_me uuid := (select auth.uid());
begin
  select * into s from horsegpt.barn_sensors x where x.id = p_sensor and x.removed_at is null for update;
  if not found or not horsegpt.is_member() or not (case when s.barn_id is null then s.created_by = v_me
      else horsegpt.barn_can(s.barn_id, case when p_do = 'take' then 'team' else 'manage' end) end) then
    raise exception 'HG_NOT_ALLOWED: you can''t change that sensor' using errcode = '42501';
  end if;
  if p_do = 'take' then update horsegpt.barn_sensors set taken_by = v_me where id = p_sensor and state = 'quiet';
  elsif p_do = 'remove' then update horsegpt.barn_sensors set removed_at = now() where id = p_sensor;
  else raise exception 'HG_BAD_VALUE: take or remove' using errcode = '22023'; end if;
end $$;

-- The device's own door, called by the site with the device's key. p_alerts: [{seq, at, title}], everything it kept while it had
-- no signal. Kept once each, told in the order they happened. An empty list is a plain "I'm here".
create or replace function horsegpt.sensor_report(p_key text, p_battery integer, p_alerts jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare s horsegpt.barn_sensors; r record; v_new integer := 0; v_id uuid; v_late integer; v_low boolean;
begin
  select * into s from horsegpt.barn_sensors x
   where x.key_hash = encode(extensions.digest(coalesce(p_key, ''), 'sha256'), 'hex') and x.removed_at is null for update;
  if not found then raise exception 'HG_NOT_ALLOWED: unknown sensor key' using errcode = '42501'; end if;
  if s.state = 'quiet' then
    perform horsegpt.sensor_tell(s.id, s.crew_told_at is not null, 'sensor_back', format('%s is back', s.name),
      format('It was quiet for %s minutes.', ceil(extract(epoch from now() - s.last_seen_at) / 60)));
  end if;
  for r in
    select (a ->> 'seq')::bigint as seq, least((a ->> 'at')::timestamptz, now()) as at, left(btrim(a ->> 'title'), 120) as title
      from jsonb_array_elements(coalesce(p_alerts, '[]'::jsonb)) a order by 2, 1
  loop
    insert into horsegpt.barn_sensor_alerts (sensor_id, seq, title, happened_at) values (s.id, r.seq, r.title, r.at)
    on conflict (sensor_id, seq) do nothing returning id into v_id;
    if v_id is null then continue; end if;
    v_new := v_new + 1;
    v_late := floor(extract(epoch from now() - r.at) / 60);
    perform horsegpt.sensor_tell(s.id, false, 'sensor_alert', format('%s: %s', s.name, r.title),
      case when v_late > 0 then format('Happened %s minutes ago, while there was no signal.', v_late) else 'Just now.' end);
  end loop;
  v_low := case when p_battery is null then s.battery_low
                when p_battery <= horsegpt.setting_int('sensor_battery_low_pct') then true
                when p_battery > horsegpt.setting_int('sensor_battery_ok_pct') then false else s.battery_low end;
  if v_low and not s.battery_low then
    perform horsegpt.sensor_tell(s.id, false, 'sensor_battery', format('%s battery is at %s percent', s.name, p_battery), 'Change or charge it before it goes quiet.');
  end if;
  update horsegpt.barn_sensors set state = 'ok', last_seen_at = now(), battery_pct = coalesce(p_battery, battery_pct), battery_low = v_low,
         quiet_since = null, taken_by = null, crew_told_at = null where id = s.id;
  return jsonb_build_object('kept', v_new);
end $$;

-- Run every minute by the job below: tells the manager when a sensor goes quiet, then the crew when nobody takes it.
create or replace function horsegpt.sensor_watch()
returns integer language plpgsql security definer set search_path = '' as $$
declare s horsegpt.barn_sensors; v_n integer := 0;
begin
  for s in select * from horsegpt.barn_sensors x where x.removed_at is null and x.state = 'ok'
              and x.last_seen_at <= now() - make_interval(mins => horsegpt.setting_int('sensor_quiet_minutes')) for update skip locked loop
    update horsegpt.barn_sensors set state = 'quiet', quiet_since = now() where id = s.id;
    v_n := v_n + horsegpt.sensor_tell(s.id, false, 'sensor_quiet', format('%s went quiet', s.name),
      format('No word for %s minutes. Check its power and signal.', floor(extract(epoch from now() - s.last_seen_at) / 60)));
  end loop;
  for s in select * from horsegpt.barn_sensors x where x.removed_at is null and x.state = 'quiet' and x.barn_id is not null
              and x.taken_by is null and x.crew_told_at is null
              and x.quiet_since <= now() - make_interval(mins => horsegpt.setting_int('sensor_crew_minutes')) for update skip locked loop
    update horsegpt.barn_sensors set crew_told_at = now() where id = s.id;
    v_n := v_n + horsegpt.sensor_tell(s.id, true, 'sensor_crew', format('%s is still quiet', s.name), 'Nobody has said they are on it. Can you check?');
  end loop;
  return v_n;
end $$;
revoke all on function horsegpt.sensor_tell(uuid, boolean, text, text, text), horsegpt.sensor_add(uuid, text, text), horsegpt.sensor_set(uuid, text),
  horsegpt.sensor_report(text, integer, jsonb), horsegpt.sensor_watch() from public, anon, authenticated;
grant execute on function horsegpt.sensor_add(uuid, text, text), horsegpt.sensor_set(uuid, text) to authenticated;
grant execute on function horsegpt.sensor_report(text, integer, jsonb), horsegpt.sensor_watch() to service_role;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('horsegpt-sensor-watch', '* * * * *', 'select horsegpt.sensor_watch()');
  end if;
end $$;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('barn_sensors', 'id', '{id}', 'device_sensor', 'barn_sensor', null, 'name', 'created_by', 'created_by', true, false, 'A sensor in a barn or trailer'),
  ('barn_sensor_alerts', 'id', '{id}', 'document_artifact', 'barn_sensor_alert', null, 'title', null, 'belongs_to', true, true, 'Something a sensor reported, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists barn_sensors_node on horsegpt.barn_sensors;
create trigger barn_sensors_node after insert or delete or update of name, created_by on horsegpt.barn_sensors for each row execute function core.sync_node_trigger();
drop trigger if exists barn_sensor_alerts_node on horsegpt.barn_sensor_alerts;
create trigger barn_sensor_alerts_node after delete on horsegpt.barn_sensor_alerts for each row execute function core.sync_node_trigger();

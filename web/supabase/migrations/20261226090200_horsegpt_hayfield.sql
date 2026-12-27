-- HayField: fields, field work with keep-off days, hay cut and baled, grazing with rest, and water.

create table horsegpt.hayfield_fields (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  parcel_id uuid references horsegpt.acrebook_parcels(id) on delete set null,
  place_id uuid references horsegpt.barn_places(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  acres numeric check (acres between 0 and 1000000),
  field_use text not null default 'both' check (field_use in ('hay', 'pasture', 'both', 'crop')),
  crop text check (char_length(crop) <= 120),
  map_json jsonb not null default '{}'::jsonb,
  rest_days integer check (rest_days between 0 and 365),
  notes text check (char_length(notes) <= 2000),
  status text not null default 'active' check (status in ('active', 'retired')),
  lat numeric check (lat between -90 and 90),
  lng numeric check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hayfield_fields_owner_idx on horsegpt.hayfield_fields (owner_id);

create index hayfield_fields_farm_id_idx on horsegpt.hayfield_fields (farm_id);

create index hayfield_fields_parcel_id_idx on horsegpt.hayfield_fields (parcel_id);

create index hayfield_fields_place_id_idx on horsegpt.hayfield_fields (place_id);

alter table horsegpt.hayfield_fields enable row level security;
alter table horsegpt.hayfield_fields force row level security;

create policy hayfield_fields_see on horsegpt.hayfield_fields for select to authenticated using (horsegpt.land_can(owner_id, farm_id, 'team'));

create policy hayfield_fields_add on horsegpt.hayfield_fields for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy hayfield_fields_change on horsegpt.hayfield_fields for update to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit')) with check (horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy hayfield_fields_remove on horsegpt.hayfield_fields for delete to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit'));

revoke all on horsegpt.hayfield_fields from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.hayfield_fields to authenticated;
grant all on horsegpt.hayfield_fields to service_role;

create trigger hayfield_fields_guard before insert or update on horsegpt.hayfield_fields for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create trigger hayfield_fields_node after delete on horsegpt.hayfield_fields for each row execute function core.sync_node_trigger();

create function horsegpt.hay_field_can(p_field uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.hayfield_fields f where f.id = p_field and horsegpt.land_can(f.owner_id, f.farm_id, p_need));
$$;
revoke all on function horsegpt.hay_field_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.hay_field_can(uuid, text) to authenticated, service_role;

create table horsegpt.hayfield_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  field_id uuid not null references horsegpt.hayfield_fields(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  kind text not null default 'other' check (kind in ('fertilize', 'spray', 'seed', 'mow', 'rake', 'bale', 'drag', 'irrigate', 'soil_test', 'fence', 'other')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  planned_on date,
  done_on date,
  product text check (char_length(product) <= 160),
  label_number text check (char_length(label_number) <= 80),
  rate text check (char_length(rate) <= 80),
  amount numeric check (amount between 0 and 10000000),
  unit text check (char_length(unit) <= 30),
  acres numeric check (acres between 0 and 1000000),
  cost_cents bigint check (cost_cents between 0 and 100000000000),
  keep_off_until date,
  hay_wait_until date,
  who_did_it text check (char_length(who_did_it) <= 120),
  notes text check (char_length(notes) <= 2000),
  expense_id uuid references horsegpt.expenses(id) on delete set null,
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  check (planned_on is not null or done_on is not null),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hayfield_jobs_owner_idx on horsegpt.hayfield_jobs (owner_id);

create index hayfield_jobs_field_id_idx on horsegpt.hayfield_jobs (field_id);

create index hayfield_jobs_farm_id_idx on horsegpt.hayfield_jobs (farm_id);

create index hayfield_jobs_expense_id_idx on horsegpt.hayfield_jobs (expense_id);

alter table horsegpt.hayfield_jobs enable row level security;
alter table horsegpt.hayfield_jobs force row level security;

create policy hayfield_jobs_see on horsegpt.hayfield_jobs for select to authenticated using (horsegpt.hay_field_can(field_id, 'team'));

create policy hayfield_jobs_add on horsegpt.hayfield_jobs for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.hay_field_can(field_id, 'edit'));

create policy hayfield_jobs_change on horsegpt.hayfield_jobs for update to authenticated using (horsegpt.hay_field_can(field_id, 'edit')) with check (horsegpt.hay_field_can(field_id, 'edit'));

create policy hayfield_jobs_remove on horsegpt.hayfield_jobs for delete to authenticated using (horsegpt.hay_field_can(field_id, 'edit'));

revoke all on horsegpt.hayfield_jobs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.hayfield_jobs to authenticated;
grant all on horsegpt.hayfield_jobs to service_role;

create trigger hayfield_jobs_guard before insert or update on horsegpt.hayfield_jobs for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create trigger hayfield_jobs_node after delete on horsegpt.hayfield_jobs for each row execute function core.sync_node_trigger();

alter table horsegpt.hayfield_lots add column farm_id uuid references horsegpt.profiles(id) on delete set null;

create index hayfield_lots_farm_id_idx on horsegpt.hayfield_lots (farm_id);

alter table horsegpt.hayfield_lots add column field_id uuid references horsegpt.hayfield_fields(id) on delete set null;

create index hayfield_lots_field_id_idx on horsegpt.hayfield_lots (field_id);

alter table horsegpt.hayfield_lots add column cutting_no integer check (cutting_no between 1 and 20);

alter table horsegpt.hayfield_lots add column cut_on date;

alter table horsegpt.hayfield_lots add column baled_on date;

alter table horsegpt.hayfield_lots add column bales integer check (bales between 0 and 1000000);

alter table horsegpt.hayfield_lots add column bale_lb numeric check (bale_lb between 0 and 5000);

alter table horsegpt.hayfield_lots add column bale_kind text check (bale_kind in ('small_square', 'large_square', 'round', 'loose'));

alter table horsegpt.hayfield_lots add column moisture_pct numeric check (moisture_pct between 0 and 100);

alter table horsegpt.hayfield_lots add column test_on date;

alter table horsegpt.hayfield_lots add column test_lab text check (char_length(test_lab) <= 120);

alter table horsegpt.hayfield_lots add column protein_pct numeric check (protein_pct between 0 and 100);

alter table horsegpt.hayfield_lots add column adf_pct numeric check (adf_pct between 0 and 100);

alter table horsegpt.hayfield_lots add column ndf_pct numeric check (ndf_pct between 0 and 100);

alter table horsegpt.hayfield_lots add column sugar_starch_pct numeric check (sugar_starch_pct between 0 and 100);

alter table horsegpt.hayfield_lots add column feed_value numeric check (feed_value between 0 and 1000);

alter table horsegpt.hayfield_lots add column cost_cents bigint check (cost_cents between 0 and 100000000000);

alter table horsegpt.hayfield_lots add column stored_at text check (char_length(stored_at) <= 160);

alter table horsegpt.hayfield_lots add column inventory_item_id uuid references horsegpt.inventory_items(id) on delete set null;

create index hayfield_lots_inventory_item_id_idx on horsegpt.hayfield_lots (inventory_item_id);

alter table horsegpt.hayfield_lots add column notes text check (char_length(notes) <= 2000);

alter table horsegpt.hayfield_lots add column gone_on date;

alter table horsegpt.hayfield_lots add column gone_how text check (gone_how in ('fed', 'sold', 'other'));

alter table horsegpt.hayfield_lots add column updated_at timestamptz not null default now();

create trigger hayfield_lots_guard before insert or update on horsegpt.hayfield_lots for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create policy hayfield_lots_farm_see on horsegpt.hayfield_lots for select to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'team'));

create policy hayfield_lots_farm_change on horsegpt.hayfield_lots for update to authenticated using (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit')) with check (farm_id is not null and horsegpt.land_can(owner_id, farm_id, 'edit'));

create table horsegpt.hayfield_grazing (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  field_id uuid not null references horsegpt.hayfield_fields(id) on delete cascade,
  group_name text not null check (char_length(btrim(group_name)) between 1 and 120),
  animal_kind text not null default 'horse' check (animal_kind in ('horse', 'cattle', 'sheep', 'goat', 'mixed')),
  head integer check (head between 1 and 100000) not null,
  average_lb numeric check (average_lb between 0 and 5000),
  in_on date not null,
  out_on date check (out_on >= in_on),
  grass_in numeric check (grass_in between 0 and 120),
  grass_out numeric check (grass_out between 0 and 120),
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hayfield_grazing_owner_idx on horsegpt.hayfield_grazing (owner_id);

create index hayfield_grazing_field_id_idx on horsegpt.hayfield_grazing (field_id);

alter table horsegpt.hayfield_grazing enable row level security;
alter table horsegpt.hayfield_grazing force row level security;

create policy hayfield_grazing_see on horsegpt.hayfield_grazing for select to authenticated using (horsegpt.hay_field_can(field_id, 'team'));

create policy hayfield_grazing_add on horsegpt.hayfield_grazing for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.hay_field_can(field_id, 'edit'));

create policy hayfield_grazing_change on horsegpt.hayfield_grazing for update to authenticated using (horsegpt.hay_field_can(field_id, 'edit')) with check (horsegpt.hay_field_can(field_id, 'edit'));

create policy hayfield_grazing_remove on horsegpt.hayfield_grazing for delete to authenticated using (horsegpt.hay_field_can(field_id, 'edit'));

revoke all on horsegpt.hayfield_grazing from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.hayfield_grazing to authenticated;
grant all on horsegpt.hayfield_grazing to service_role;

create trigger hayfield_grazing_guard before insert or update on horsegpt.hayfield_grazing for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create trigger hayfield_grazing_node after delete on horsegpt.hayfield_grazing for each row execute function core.sync_node_trigger();

create table horsegpt.hayfield_waters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  farm_id uuid references horsegpt.profiles(id) on delete set null,
  field_id uuid references horsegpt.hayfield_fields(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  kind text not null default 'well' check (kind in ('well', 'ditch', 'pond', 'pivot', 'hydrant', 'other')),
  right_number text check (char_length(right_number) <= 80),
  reading_unit text check (char_length(reading_unit) <= 30),
  turn_every_days integer check (turn_every_days between 1 and 365),
  next_turn_on date,
  turn_hours numeric check (turn_hours between 0 and 1000),
  notes text check (char_length(notes) <= 1000),
  tz text not null default 'America/Chicago' check (char_length(tz) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hayfield_waters_owner_idx on horsegpt.hayfield_waters (owner_id);

create index hayfield_waters_farm_id_idx on horsegpt.hayfield_waters (farm_id);

create index hayfield_waters_field_id_idx on horsegpt.hayfield_waters (field_id);

alter table horsegpt.hayfield_waters enable row level security;
alter table horsegpt.hayfield_waters force row level security;

create policy hayfield_waters_see on horsegpt.hayfield_waters for select to authenticated using (horsegpt.land_can(owner_id, farm_id, 'team'));

create policy hayfield_waters_add on horsegpt.hayfield_waters for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy hayfield_waters_change on horsegpt.hayfield_waters for update to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit')) with check (horsegpt.land_can(owner_id, farm_id, 'edit'));

create policy hayfield_waters_remove on horsegpt.hayfield_waters for delete to authenticated using (horsegpt.land_can(owner_id, farm_id, 'edit'));

revoke all on horsegpt.hayfield_waters from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.hayfield_waters to authenticated;
grant all on horsegpt.hayfield_waters to service_role;

create trigger hayfield_waters_guard before insert or update on horsegpt.hayfield_waters for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create trigger hayfield_waters_node after delete on horsegpt.hayfield_waters for each row execute function core.sync_node_trigger();

create function horsegpt.hay_water_can(p_water uuid, p_need text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.hayfield_waters w where w.id = p_water and horsegpt.land_can(w.owner_id, w.farm_id, p_need));
$$;
revoke all on function horsegpt.hay_water_can(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.hay_water_can(uuid, text) to authenticated, service_role;

create table horsegpt.hayfield_water_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  water_id uuid not null references horsegpt.hayfield_waters(id) on delete cascade,
  on_date date not null,
  reading numeric check (reading between 0 and 1000000000000),
  hours numeric check (hours between 0 and 1000),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index hayfield_water_logs_owner_idx on horsegpt.hayfield_water_logs (owner_id);

create index hayfield_water_logs_water_id_idx on horsegpt.hayfield_water_logs (water_id);

alter table horsegpt.hayfield_water_logs enable row level security;
alter table horsegpt.hayfield_water_logs force row level security;

create policy hayfield_water_logs_see on horsegpt.hayfield_water_logs for select to authenticated using (horsegpt.hay_water_can(water_id, 'team'));

create policy hayfield_water_logs_add on horsegpt.hayfield_water_logs for insert to authenticated with check (owner_id = (select auth.uid()) and horsegpt.hay_water_can(water_id, 'edit'));

create policy hayfield_water_logs_change on horsegpt.hayfield_water_logs for update to authenticated using (horsegpt.hay_water_can(water_id, 'edit')) with check (horsegpt.hay_water_can(water_id, 'edit'));

create policy hayfield_water_logs_remove on horsegpt.hayfield_water_logs for delete to authenticated using (horsegpt.hay_water_can(water_id, 'edit'));

revoke all on horsegpt.hayfield_water_logs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.hayfield_water_logs to authenticated;
grant all on horsegpt.hayfield_water_logs to service_role;

create trigger hayfield_water_logs_guard before insert or update on horsegpt.hayfield_water_logs for each row execute function horsegpt.land_row_guard('hayfield_rows_per_day');

create trigger hayfield_water_logs_node after delete on horsegpt.hayfield_water_logs for each row execute function core.sync_node_trigger();

create trigger hayfield_jobs_due after insert or update or delete on horsegpt.hayfield_jobs for each row execute function horsegpt.land_due_sync('title', 'planned_on', 'done_on', 'barn', 'shared', '');

create trigger hayfield_waters_due after insert or update or delete on horsegpt.hayfield_waters for each row execute function horsegpt.land_due_sync('name', 'next_turn_on', '', 'barn', 'shared', 'Water turn:');

-- A job is under the same farm as its field, so the farm's team sees it on their calendar.

create function horsegpt.hay_job_farm() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  select f.farm_id into new.farm_id from horsegpt.hayfield_fields f where f.id = new.field_id;
  return new;
end;
$$;
revoke all on function horsegpt.hay_job_farm() from public, anon, authenticated;

create trigger hayfield_jobs_farm before insert or update on horsegpt.hayfield_jobs for each row execute function horsegpt.hay_job_farm();

create function horsegpt.hay_field_moved() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  update horsegpt.hayfield_jobs set farm_id = new.farm_id where field_id = new.id;
  return null;
end;
$$;
revoke all on function horsegpt.hay_field_moved() from public, anon, authenticated;

create trigger hayfield_fields_moved after update of farm_id on horsegpt.hayfield_fields for each row when (old.farm_id is distinct from new.farm_id) execute function horsegpt.hay_field_moved();

-- Turns keep their rotation: the next one is the first turn day after the day that was run, however late that was.

create function horsegpt.hay_next_turn(p_due date, p_every integer, p_on date) returns date language sql immutable set search_path = '' as $$
  select case when p_every is null then null when p_due is null then p_on + p_every
              else p_due + p_every * greatest(1, ceil((p_on - p_due + 1)::numeric / p_every)::integer) end;
$$;
revoke all on function horsegpt.hay_next_turn(date, integer, date) from public, anon, authenticated;
grant execute on function horsegpt.hay_next_turn(date, integer, date) to authenticated, service_role;

-- A water turn that was run goes in the log and the next one is dated.

create function horsegpt.hay_turn_done(p_water uuid, p_on date, p_hours numeric) returns date language plpgsql volatile security invoker set search_path = '' as $$
declare w horsegpt.hayfield_waters; v_next date;
begin
  select * into w from horsegpt.hayfield_waters where id = p_water;
  if not found then raise exception 'HG_NOT_FOUND: water' using errcode = '22023'; end if;
  insert into horsegpt.hayfield_water_logs (water_id, on_date, hours) values (w.id, coalesce(p_on, current_date), coalesce(p_hours, w.turn_hours));
  v_next := horsegpt.hay_next_turn(w.next_turn_on, w.turn_every_days, coalesce(p_on, current_date));
  update horsegpt.hayfield_waters set next_turn_on = v_next where id = w.id;
  return v_next;
end;
$$;
revoke all on function horsegpt.hay_turn_done(uuid, date, numeric) from public, anon, authenticated;
grant execute on function horsegpt.hay_turn_done(uuid, date, numeric) to authenticated, service_role;

-- Anyone can make a calendar item that names any row, so ticking one off changes the row only when the member ticking it may change that row by the app's own rule.

create function horsegpt.hay_calendar_done() returns trigger language plpgsql volatile security definer set search_path = '' as $$
begin
  if pg_trigger_depth() > 1 then return null; end if;
  if new.source_table = 'hayfield_jobs' then
    update horsegpt.hayfield_jobs set done_on = current_date where id = new.source_id and done_on is null and horsegpt.hay_field_can(field_id, 'edit');
  elsif horsegpt.hay_water_can(new.source_id, 'edit') then
    insert into horsegpt.hayfield_water_logs (owner_id, water_id, on_date, hours) select (select auth.uid()), w.id, current_date, w.turn_hours from horsegpt.hayfield_waters w where w.id = new.source_id;
    update horsegpt.hayfield_waters set next_turn_on = horsegpt.hay_next_turn(next_turn_on, turn_every_days, current_date) where id = new.source_id;
  end if;
  return null;
end;
$$;
revoke all on function horsegpt.hay_calendar_done() from public, anon, authenticated;

create trigger hay_calendar_done after update of status on horsegpt.calendar_events for each row
  when (new.status = 'done' and old.status = 'open' and new.source_table in ('hayfield_jobs', 'hayfield_waters')) execute function horsegpt.hay_calendar_done();

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('hayfield_rows_per_day', '300', false, false, 'Counts fields, jobs, hay, grazing and water together.', 'integer', 1, 10000, null, false, 'Field records a member can add in a day', 'HayField', 'rows'),
  ('hayfield_rest_days', '28', false, false, 'Used when a field has no rest days of its own.', 'integer', 1, 365, null, false, 'Days a pasture rests before it is ready', 'HayField', 'days'),
  ('hayfield_grass_lb_inch', '200', false, false, 'Pounds of dry grass an acre holds per inch. Varies with the stand; used for days of grass left.', 'integer', 10, 1000, null, false, 'Dry grass per acre for each inch of height', 'HayField', 'lb'),
  ('hayfield_grass_leave_in', '3.0', false, false, 'Grass below this height is not counted as feed.', 'number', 0, 24, null, false, 'Inches of grass to leave', 'HayField', 'inches'),
  ('hayfield_grass_use_pct', '50', false, false, 'The rest is trampled, soiled or left.', 'integer', 1, 100, null, false, 'Share of the grass animals really eat', 'HayField', '%'),
  ('hayfield_intake_pct', '2.0', false, false, 'Used for days of grass and hay left.', 'number', 0.5, 5, null, false, 'Dry feed a day as a share of body weight', 'HayField', '%'),
  ('hayfield_horse_lb', '1100', false, false, 'Average weight of a horse or cow when the member leaves it blank.', 'integer', 100, 3000, null, false, 'Weight used when none is given', 'HayField', 'lb'),
  ('hayfield_wind_low', '3', false, false, 'Very still air can carry spray far. The product label always wins.', 'integer', 0, 50, null, false, 'Lowest wind for spraying', 'HayField', 'mph'),
  ('hayfield_wind_high', '10', false, false, 'Above this the day is marked too windy. The product label always wins.', 'integer', 0, 50, null, false, 'Highest wind for spraying', 'HayField', 'mph'),
  ('hayfield_dry_days', '3', false, false, 'How many dry days the forecast needs before a day is marked good for cutting.', 'integer', 1, 10, null, false, 'Dry days in a row to cut hay', 'HayField', 'days'),
  ('hayfield_rain_pct', '20', false, false, 'Days above this do not count as dry.', 'integer', 0, 100, null, false, 'Chance of rain that still counts as dry', 'HayField', '%'),
  ('hayfield_bale_wet_pct', '18', false, false, 'Bales wetter than this can heat and catch fire; the page says to check them.', 'integer', 5, 60, null, false, 'Bale moisture that brings up a heat warning', 'HayField', '%')
  on conflict (key) do nothing;

insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
  select key, 'hayfield', category, value_kind, jsonb_strip_nulls(jsonb_build_object('min', min_value, 'max', max_value, 'max_length', max_length)), unit, label, description, 'low'
  from horsegpt.system_settings where key in ('hayfield_rows_per_day', 'hayfield_rest_days', 'hayfield_grass_lb_inch', 'hayfield_grass_leave_in', 'hayfield_grass_use_pct', 'hayfield_intake_pct', 'hayfield_horse_lb', 'hayfield_wind_low', 'hayfield_wind_high', 'hayfield_dry_days', 'hayfield_rain_pct', 'hayfield_bale_wet_pct');

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('hayfield_fields', 'id', '{id}', 'land_parcel_paddock', 'hay_field', null, 'name', 'owner_id', 'belongs_to', true, true, 'A hay field or pasture'),
  ('hayfield_jobs', 'id', '{id}', 'task_schedule_trip', 'field_job', null, 'title', 'owner_id', 'belongs_to', true, true, 'A job done or planned on a field'),
  ('hayfield_grazing', 'id', '{id}', 'herd_or_lot', 'grazing_turn', null, 'group_name', 'owner_id', 'belongs_to', true, true, 'Animals on a pasture between two dates'),
  ('hayfield_waters', 'id', '{id}', 'land_parcel_paddock', 'water_source', null, 'name', 'owner_id', 'belongs_to', true, true, 'A well, ditch, pond or pivot, with its water turn'),
  ('hayfield_water_logs', 'id', '{id}', 'document_artifact', 'water_log', null, 'notes', 'owner_id', 'belongs_to', true, true, 'A water turn that was run or a well reading')
  on conflict (home_table) do nothing;

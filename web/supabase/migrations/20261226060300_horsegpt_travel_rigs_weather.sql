-- Trailers and trucks: weights and upkeep. The roadside card a member fills in before they need it. Weather for more than one place, and a ground log with dates.
-- Additive. Undo: supabase/undo/UNDO_20261226060300_horsegpt_travel_rigs_weather.sql

create table if not exists horsegpt.rig_facts (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null unique references horsegpt.equipment (id) on delete cascade,
  rig_type text check (rig_type in ('bumper_pull', 'gooseneck', 'stock', 'living_quarters', 'van', 'pickup', 'semi', 'other')),
  stalls integer check (stalls between 0 and 40),
  empty_lb integer check (empty_lb between 100 and 100000),
  max_lb integer check (max_lb between 100 and 200000),
  tow_lb integer check (tow_lb between 100 and 200000),
  length_ft numeric(4,1) check (length_ft > 0 and length_ft <= 100),
  height_ft numeric(3,1) check (height_ft > 0 and height_ft <= 20),
  plate text check (char_length(plate) <= 20),
  tire_size text check (char_length(tire_size) <= 40),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.rig_facts is 'What a trailer or truck weighs, holds and can pull. Read by whoever can read the item.';
comment on column horsegpt.rig_facts.max_lb is 'The most it may weigh loaded, from its plate (GVWR).';
comment on column horsegpt.rig_facts.tow_lb is 'The most this truck may pull.';

create table if not exists horsegpt.rig_checks (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references horsegpt.equipment (id) on delete cascade,
  added_by uuid default auth.uid() references auth.users (id) on delete set null,
  kind text not null check (kind in ('tires', 'spare', 'floor', 'bearings', 'brakes', 'lights', 'hitch', 'oil', 'registration', 'inspection', 'insurance', 'other')),
  label text check (char_length(label) <= 120),
  done_on date,
  due_on date,
  odometer integer check (odometer between 0 and 5000000),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  check (done_on is not null or due_on is not null)
);
create index if not exists rig_checks_equipment_idx on horsegpt.rig_checks (equipment_id, kind, created_at desc);
create index if not exists rig_checks_by_idx on horsegpt.rig_checks (added_by) where added_by is not null;
comment on table horsegpt.rig_checks is 'Upkeep done on a trailer or truck and when it is due again. The newest line of each kind counts.';

create table if not exists horsegpt.roadside_cards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  plan_name text check (char_length(plan_name) <= 80),
  plan_phone text check (plan_phone ~ '^[0-9+() .-]{7,25}$'),
  plan_number text check (char_length(plan_number) <= 60),
  rig_words text check (char_length(rig_words) <= 300),
  notes text check (char_length(notes) <= 500),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.roadside_cards is 'A member''s roadside plan and rig description, ready to read out. Only they read it.';

create table if not exists horsegpt.weather_places (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now(),
  unique (owner_id, label)
);
comment on table horsegpt.weather_places is 'Extra places a member keeps on the weather page. Only they read them.';

alter table horsegpt.ranchsky_notes add column if not exists kind text not null default 'other' check (kind in ('ground', 'rain', 'snow', 'pasture', 'hay', 'storm', 'water', 'other'));
alter table horsegpt.ranchsky_notes add column if not exists noted_on date not null default current_date;
alter table horsegpt.ranchsky_notes add column if not exists rain_in numeric(5,2) check (rain_in >= 0 and rain_in <= 60);
create index if not exists ranchsky_notes_owner_day_idx on horsegpt.ranchsky_notes (owner_id, noted_on desc);

create or replace function horsegpt.rig_can(p_equipment uuid, p_need text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.equipment e where e.id = p_equipment and horsegpt.is_member()
    and case when e.barn_id is null then e.created_by = (select auth.uid()) else horsegpt.barn_can(e.barn_id, p_need) end);
$$;
create or replace function horsegpt.guard_weather_places()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.weather_places x where x.owner_id = new.owner_id) >= horsegpt.setting_int('weather_places_max') then
    raise exception 'HG_LIMIT: % places', horsegpt.setting_int('weather_places_max') using errcode = '54000';
  end if;
  return new;
end $$;
create trigger weather_places_limit before insert on horsegpt.weather_places for each row execute function horsegpt.guard_weather_places();
create trigger rig_facts_touch before update on horsegpt.rig_facts for each row execute function horsegpt.touch_updated_at();
create trigger roadside_cards_touch before update on horsegpt.roadside_cards for each row execute function horsegpt.touch_updated_at();

alter table horsegpt.rig_facts enable row level security;
alter table horsegpt.rig_facts force row level security;
alter table horsegpt.rig_checks enable row level security;
alter table horsegpt.rig_checks force row level security;
alter table horsegpt.roadside_cards enable row level security;
alter table horsegpt.roadside_cards force row level security;
alter table horsegpt.weather_places enable row level security;
alter table horsegpt.weather_places force row level security;

create policy rig_facts_read on horsegpt.rig_facts for select to authenticated using (horsegpt.rig_can(equipment_id, 'team'));
create policy rig_facts_add on horsegpt.rig_facts for insert to authenticated with check (horsegpt.rig_can(equipment_id, 'edit'));
create policy rig_facts_edit on horsegpt.rig_facts for update to authenticated using (horsegpt.rig_can(equipment_id, 'edit')) with check (horsegpt.rig_can(equipment_id, 'edit'));
create policy rig_checks_read on horsegpt.rig_checks for select to authenticated using (horsegpt.rig_can(equipment_id, 'team'));
create policy rig_checks_add on horsegpt.rig_checks for insert to authenticated with check (horsegpt.rig_can(equipment_id, 'edit') and added_by = (select auth.uid()));
create policy rig_checks_drop on horsegpt.rig_checks for delete to authenticated using (horsegpt.rig_can(equipment_id, 'edit'));
create policy roadside_cards_mine on horsegpt.roadside_cards for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (select horsegpt.is_member()));
create policy weather_places_mine on horsegpt.weather_places for all to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()) and (select horsegpt.is_member()));

revoke all on horsegpt.rig_facts, horsegpt.rig_checks, horsegpt.roadside_cards, horsegpt.weather_places from public, anon, authenticated;
grant select on horsegpt.rig_facts, horsegpt.rig_checks, horsegpt.roadside_cards, horsegpt.weather_places to authenticated;
grant insert (equipment_id, rig_type, stalls, empty_lb, max_lb, tow_lb, length_ft, height_ft, plate, tire_size), update (equipment_id, rig_type, stalls, empty_lb, max_lb, tow_lb, length_ft, height_ft, plate, tire_size) on horsegpt.rig_facts to authenticated;
grant insert (equipment_id, kind, label, done_on, due_on, odometer, notes), delete on horsegpt.rig_checks to authenticated;
grant insert (owner_id, plan_name, plan_phone, plan_number, rig_words, notes), update (owner_id, plan_name, plan_phone, plan_number, rig_words, notes), delete on horsegpt.roadside_cards to authenticated;
grant insert (label, lat, lng), delete on horsegpt.weather_places to authenticated;
grant select, insert, update, delete on horsegpt.rig_facts, horsegpt.rig_checks, horsegpt.roadside_cards, horsegpt.weather_places to service_role;
revoke all on function horsegpt.guard_weather_places() from public, anon, authenticated;
revoke all on function horsegpt.rig_can(uuid, text) from public, anon;
grant execute on function horsegpt.rig_can(uuid, text) to authenticated, service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('rig_facts', 'id', '{id}', 'equipment_vehicle', 'rig_facts', null, null, null, 'belongs_to', true, true, 'Weights and sizes of a trailer or truck, made a node when first looked up'),
  ('rig_checks', 'id', '{id}', 'equipment_vehicle', 'rig_check', null, null, 'added_by', 'logged_by', true, true, 'Upkeep on a trailer or truck, made a node when first looked up'),
  ('roadside_cards', 'id', '{id}', 'document_artifact', 'roadside_card', null, null, 'owner_id', 'owned_by', true, true, 'A member''s roadside plan, made a node when first looked up'),
  ('weather_places', 'id', '{id}', 'place_venue', 'weather_place', null, null, 'owner_id', 'owned_by', true, true, 'A place on a member''s weather page, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger rig_facts_node after delete on horsegpt.rig_facts for each row execute function core.sync_node_trigger();
create trigger rig_checks_node after delete on horsegpt.rig_checks for each row execute function core.sync_node_trigger();
create trigger roadside_cards_node after delete on horsegpt.roadside_cards for each row execute function core.sync_node_trigger();
create trigger weather_places_node after delete on horsegpt.weather_places for each row execute function core.sync_node_trigger();

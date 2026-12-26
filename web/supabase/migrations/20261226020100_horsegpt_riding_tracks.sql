-- Rides that remember who may see them, long tracks to cut up later, arena markers, runs, straps and tags. Additive.
-- Undo: supabase/undo/UNDO_20261226020100_horsegpt_riding_tracks.sql
alter table horsegpt.training_logs
  add column day_type text check (day_type ~ '^[a-z0-9_]{2,60}$'),
  add column visibility text check (visibility in ('public', 'members', 'team', 'private')),
  add column started_at timestamptz,
  add column climb_m numeric check (climb_m >= 0),
  add column weather jsonb check (jsonb_typeof(weather) = 'object' and pg_column_size(weather) <= 2000),
  add column track_id uuid,
  add column plan_id uuid references horsegpt.training_plans (id) on delete set null,
  add column gait_edit jsonb check (jsonb_typeof(gait_edit) = 'object');
comment on column horsegpt.training_logs.visibility is 'Who sees the ride. Empty: saved before riders could choose, so only the rider and the horse''s people.';
comment on column horsegpt.training_logs.day_type is 'The kind picked from ride_lists (day_type). kind keeps the older short list.';
-- "Only me" means only me, whoever else can see the horse.
create policy training_logs_only_me on horsegpt.training_logs as restrictive for select to authenticated
  using (rider_id = (select auth.uid()) or visibility is distinct from 'private');
-- A ride another screen saves without asking (a file, the timer) keeps the rider's own Only me. A video stays open to the coach it is sent to.
create or replace function horsegpt._ride_unasked()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from horsegpt.ride_prefs p where p.user_id = new.rider_id and p.visibility = 'private') then new.visibility := 'private'; end if;
  return new;
end $$;
revoke all on function horsegpt._ride_unasked() from public, anon, authenticated;
create trigger training_logs_unasked before insert on horsegpt.training_logs for each row
  when (new.visibility is null and new.video_path is null) execute function horsegpt._ride_unasked();

create table horsegpt.ride_tracks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  tracker text not null default 'person' check (tracker in ('person', 'horse')),
  label text check (char_length(label) <= 80),
  started_at timestamptz not null,
  ended_at timestamptz,
  route jsonb not null check (jsonb_typeof(route) = 'object' and pg_column_size(route) <= 2000000),
  breaks integer[] not null default '{}' check (cardinality(breaks) <= 2000),
  accuracy_m numeric check (accuracy_m >= 0),
  client_ref uuid unique,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.ride_tracks is 'A long track (a whole day, or one phone on one horse) before it is cut into rides.';
alter table horsegpt.ride_tracks enable row level security;
alter table horsegpt.ride_tracks force row level security;
create policy ride_tracks_own on horsegpt.ride_tracks for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member() and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
revoke all on horsegpt.ride_tracks from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_tracks to authenticated;
grant all on horsegpt.ride_tracks to service_role;
create trigger ride_tracks_touch before update on horsegpt.ride_tracks for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_tracks', 'id', '{id}', 'task_schedule_trip', 'ride_track', null, 'label', 'user_id', 'created_by', true, true, 'All-day and per-horse tracks')
on conflict (home_table) do nothing;
create trigger ride_tracks_node after delete on horsegpt.ride_tracks for each row execute function core.sync_node_trigger();
create index ride_tracks_user_idx on horsegpt.ride_tracks (user_id, started_at desc);
alter table horsegpt.training_logs add constraint training_logs_track_fkey foreign key (track_id) references horsegpt.ride_tracks (id) on delete set null;
create index training_logs_track_idx on horsegpt.training_logs (track_id) where track_id is not null;

create table horsegpt.ride_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'arena' check (kind in ('arena', 'barn', 'trailhead', 'other')),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  radius_m integer not null default 75 check (radius_m between 10 and 2000),
  pattern text check (pattern ~ '^[a-z0-9_]{2,60}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.ride_places is 'Arenas, barns and trailheads a rider saved, with the size that counts as being there.';
alter table horsegpt.ride_places enable row level security;
alter table horsegpt.ride_places force row level security;
create policy ride_places_own on horsegpt.ride_places for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member());
revoke all on horsegpt.ride_places from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_places to authenticated;
grant all on horsegpt.ride_places to service_role;
create trigger ride_places_touch before update on horsegpt.ride_places for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_places', 'id', '{id}', 'place_venue', 'ride_place', null, 'name', 'user_id', 'created_by', true, true, 'Arenas, barns and trailheads riders saved')
on conflict (home_table) do nothing;
create trigger ride_places_node after delete on horsegpt.ride_places for each row execute function core.sync_node_trigger();
create index ride_places_user_idx on horsegpt.ride_places (user_id);

create table horsegpt.ride_markers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id uuid not null references horsegpt.ride_places (id) on delete cascade,
  seq smallint not null check (seq between 1 and 60),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy_m numeric check (accuracy_m >= 0),
  samples smallint not null default 1 check (samples between 1 and 200),
  created_at timestamptz not null default now(),
  unique (place_id, seq)
);
comment on table horsegpt.ride_markers is 'A barrel, pole or letter a rider marked by standing at it. The place is the average of several GPS readings.';
alter table horsegpt.ride_markers enable row level security;
alter table horsegpt.ride_markers force row level security;
create policy ride_markers_own on horsegpt.ride_markers for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and horsegpt.is_member() and exists (select 1 from horsegpt.ride_places p where p.id = place_id and p.user_id = (select auth.uid())));
revoke all on horsegpt.ride_markers from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_markers to authenticated;
grant all on horsegpt.ride_markers to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_markers', 'id', '{id}', 'place_venue', 'ride_marker', null, 'name', 'user_id', 'created_by', true, true, 'Barrels, poles and letters riders marked')
on conflict (home_table) do nothing;
create trigger ride_markers_node after delete on horsegpt.ride_markers for each row execute function core.sync_node_trigger();
create table horsegpt.ride_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  place_id uuid references horsegpt.ride_places (id) on delete set null,
  pattern text check (pattern ~ '^[a-z0-9_]{2,60}$'),
  from_ms bigint not null,
  to_ms bigint not null,
  seconds numeric not null check (seconds >= 0 and seconds <= 86400),
  path jsonb not null check (jsonb_typeof(path) = 'array' and pg_column_size(path) <= 300000),
  marks jsonb not null default '[]'::jsonb check (jsonb_typeof(marks) = 'array' and pg_column_size(marks) <= 20000),
  drill text check (char_length(drill) <= 80),
  confirmed boolean not null default false,
  created_at timestamptz not null default now(),
  check (to_ms >= from_ms),
  unique (log_id, from_ms)
);
comment on table horsegpt.ride_runs is 'One pass at a pattern or a drill inside a ride: its path, how close it came to each marker, and the drill name once the rider confirms it.';
alter table horsegpt.ride_runs enable row level security;
alter table horsegpt.ride_runs force row level security;
create policy ride_runs_select on horsegpt.ride_runs for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.training_logs l where l.id = log_id));
create policy ride_runs_insert on horsegpt.ride_runs for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member() and exists (select 1 from horsegpt.training_logs l where l.id = log_id and l.rider_id = (select auth.uid())));
create policy ride_runs_update on horsegpt.ride_runs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.training_logs l where l.id = log_id and l.rider_id = (select auth.uid())));
create policy ride_runs_delete on horsegpt.ride_runs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_runs from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_runs to authenticated;
grant all on horsegpt.ride_runs to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_runs', 'id', '{id}', 'entry_run_result', 'ride_run', null, 'drill', 'user_id', 'created_by', true, true, 'Runs and drills found inside rides')
on conflict (home_table) do nothing;
create trigger ride_runs_node after delete on horsegpt.ride_runs for each row execute function core.sync_node_trigger();
create index ride_runs_place_idx on horsegpt.ride_runs (place_id);

create table horsegpt.ride_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  kind text not null check (kind in ('strap', 'tag')),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  device_ref text not null check (char_length(device_ref) between 1 and 200),
  last_seen_at timestamptz,
  last_lat double precision check (last_lat between -90 and 90),
  last_lng double precision check (last_lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_ref)
);
comment on table horsegpt.ride_devices is 'Heart-rate straps and horse tags a member paired, the horse each is on, and where a tag was last seen.';
alter table horsegpt.ride_devices enable row level security;
alter table horsegpt.ride_devices force row level security;
create policy ride_devices_select on horsegpt.ride_devices for select to authenticated using (user_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_see_horse(animal_id, 'training')));
create policy ride_devices_insert on horsegpt.ride_devices for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member() and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy ride_devices_update on horsegpt.ride_devices for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy ride_devices_delete on horsegpt.ride_devices for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_devices from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_devices to authenticated;
grant all on horsegpt.ride_devices to service_role;
create trigger ride_devices_touch before update on horsegpt.ride_devices for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_devices', 'id', '{id}', 'device_sensor', 'ride_device', null, 'label', 'user_id', 'created_by', true, true, 'Straps and tags members paired')
on conflict (home_table) do nothing;
create trigger ride_devices_node after delete on horsegpt.ride_devices for each row execute function core.sync_node_trigger();
create table horsegpt.ride_heart (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_id uuid not null unique references horsegpt.training_logs (id) on delete cascade,
  source text not null check (source in ('strap', 'file')),
  avg_bpm smallint not null check (avg_bpm between 15 and 300),
  max_bpm smallint not null check (max_bpm between 15 and 300),
  samples jsonb not null check (jsonb_typeof(samples) = 'array' and pg_column_size(samples) <= 300000),
  created_at timestamptz not null default now()
);
comment on table horsegpt.ride_heart is 'Heart rate through one ride, from a strap or a file. Seen by the rider and the horse''s owner only.';
alter table horsegpt.ride_heart enable row level security;
alter table horsegpt.ride_heart force row level security;
create policy ride_heart_select on horsegpt.ride_heart for select to authenticated using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.training_logs l where l.id = log_id and horsegpt.owns_animal(l.animal_id)));
create policy ride_heart_insert on horsegpt.ride_heart for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member() and exists (select 1 from horsegpt.training_logs l where l.id = log_id and l.rider_id = (select auth.uid())));
create policy ride_heart_update on horsegpt.ride_heart for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and exists (select 1 from horsegpt.training_logs l where l.id = log_id and l.rider_id = (select auth.uid())));
create policy ride_heart_delete on horsegpt.ride_heart for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_heart from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_heart to authenticated;
grant all on horsegpt.ride_heart to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_heart', 'id', '{id}', 'health_compliance_cert', 'ride_heart', null, null, 'user_id', 'created_by', true, true, 'Heart rate through a ride')
on conflict (home_table) do nothing;
create trigger ride_heart_node after delete on horsegpt.ride_heart for each row execute function core.sync_node_trigger();

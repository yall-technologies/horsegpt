-- Riding tools (group d): member settings (units, barn location for weather), goals with logs (streaks and
-- badges are worked out in lib/goals.ts), arena and course layouts, and lesson-horse workload limits and uses.
-- Every row belongs to one member (user_id = auth.uid()). Horse-linked rows must point at the member's own horse.
-- Needs only the wave 1 tables (auth.users, horsegpt.animals, horsegpt.is_member()).

-- A horse the signed-in member owns.
create or replace function horsegpt.owns_animal(p_animal uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.animals a where a.id = p_animal and a.owner_id = (select auth.uid()));
$$;
revoke all on function horsegpt.owns_animal(uuid) from public, anon;
grant execute on function horsegpt.owns_animal(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- member_settings: one row per member. Units for every screen, and where their barn is (for weather).
-- ---------------------------------------------------------------------------
create table horsegpt.member_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  weight_unit text not null default 'lb' check (weight_unit in ('lb', 'kg')),
  height_unit text not null default 'hh' check (height_unit in ('hh', 'cm')),
  distance_unit text not null default 'mi' check (distance_unit in ('mi', 'km')),
  temp_unit text not null default 'F' check (temp_unit in ('F', 'C')),
  barn_label text check (barn_label is null or char_length(barn_label) between 1 and 120),
  barn_lat numeric(8, 5) check (barn_lat is null or barn_lat between -90 and 90),
  barn_lon numeric(8, 5) check (barn_lon is null or barn_lon between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((barn_lat is null) = (barn_lon is null))
);
create trigger member_settings_touch before update on horsegpt.member_settings
  for each row execute function horsegpt.touch_updated_at();

-- ---------------------------------------------------------------------------
-- goals + goal_logs
-- counts: 'days' = days with at least one log in the period ("ride 5 days a week"); 'times' = sum of amounts
-- ("haul to 10 rodeos"). source: 'manual' = the member logs it here; 'rides' = rides and lessons from the
-- lesson-horse log (and the training log when that table exists) count by themselves.
-- ---------------------------------------------------------------------------
create table horsegpt.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  counts text not null default 'times' check (counts in ('days', 'times')),
  target int not null check (target between 1 and 100000),
  period text not null default 'week' check (period in ('day', 'week', 'month', 'year', 'total')),
  source text not null default 'manual' check (source in ('manual', 'rides')),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  starts_on date not null default current_date,
  ends_on date check (ends_on is null or ends_on >= starts_on),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goals_user_idx on horsegpt.goals (user_id, created_at);
create trigger goals_touch before update on horsegpt.goals
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.goal_logs (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references horsegpt.goals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  on_date date not null default current_date,
  amount int not null default 1 check (amount between 1 and 10000),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index goal_logs_goal_idx on horsegpt.goal_logs (goal_id, on_date);
create index goal_logs_user_idx on horsegpt.goal_logs (user_id);

-- ---------------------------------------------------------------------------
-- arena_layouts: a drawn arena or course. Sizes, positions and stride are in the layout's own unit.
-- elements: [{ id, type: barrel|jump|oxer|pole|cone|start, x, y, rot, label? }]
-- ---------------------------------------------------------------------------
create table horsegpt.arena_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'custom' check (kind in ('barrels', 'jumps', 'poles', 'custom')),
  unit text not null default 'ft' check (unit in ('ft', 'm')),
  width numeric not null check (width between 10 and 2000),
  length numeric not null check (length between 10 and 2000),
  stride numeric not null default 12 check (stride between 1 and 50),
  elements jsonb not null default '[]'::jsonb
    check (jsonb_typeof(elements) = 'array' and jsonb_array_length(elements) <= 200 and pg_column_size(elements) <= 60000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index arena_layouts_user_idx on horsegpt.arena_layouts (user_id, updated_at desc);
create trigger arena_layouts_touch before update on horsegpt.arena_layouts
  for each row execute function horsegpt.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Lesson horses: a horse with a limits row is a lesson horse. Each ride or lesson is one horse_uses row.
-- ---------------------------------------------------------------------------
create table horsegpt.horse_limits (
  animal_id uuid primary key references horsegpt.animals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  max_rides_day int check (max_rides_day is null or max_rides_day between 1 and 50),
  max_minutes_day int check (max_minutes_day is null or max_minutes_day between 1 and 1440),
  max_rides_week int check (max_rides_week is null or max_rides_week between 1 and 300),
  max_minutes_week int check (max_minutes_week is null or max_minutes_week between 1 and 10080),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index horse_limits_user_idx on horsegpt.horse_limits (user_id);
create trigger horse_limits_touch before update on horsegpt.horse_limits
  for each row execute function horsegpt.touch_updated_at();

create table horsegpt.horse_uses (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references horsegpt.animals (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  used_on date not null default current_date,
  kind text not null default 'lesson' check (kind in ('lesson', 'ride', 'training', 'other')),
  minutes int check (minutes is null or minutes between 1 and 600),
  rider text check (rider is null or char_length(rider) <= 80),
  note text check (note is null or char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index horse_uses_animal_idx on horsegpt.horse_uses (animal_id, used_on desc);
create index horse_uses_user_idx on horsegpt.horse_uses (user_id, used_on desc);

-- ---------------------------------------------------------------------------
-- Row-level security: each member sees and changes only their own rows. Nothing for anon.
-- ---------------------------------------------------------------------------
alter table horsegpt.member_settings enable row level security;
alter table horsegpt.member_settings force row level security;
alter table horsegpt.goals enable row level security;
alter table horsegpt.goals force row level security;
alter table horsegpt.goal_logs enable row level security;
alter table horsegpt.goal_logs force row level security;
alter table horsegpt.arena_layouts enable row level security;
alter table horsegpt.arena_layouts force row level security;
alter table horsegpt.horse_limits enable row level security;
alter table horsegpt.horse_limits force row level security;
alter table horsegpt.horse_uses enable row level security;
alter table horsegpt.horse_uses force row level security;

create policy member_settings_own on horsegpt.member_settings for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member());

create policy goals_own on horsegpt.goals for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
    and (animal_id is null or horsegpt.owns_animal(animal_id)));

create policy goal_logs_own on horsegpt.goal_logs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from horsegpt.goals g where g.id = goal_id and g.user_id = (select auth.uid())));

create policy arena_layouts_own on horsegpt.arena_layouts for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member());

create policy horse_limits_own on horsegpt.horse_limits for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.owns_animal(animal_id));

create policy horse_uses_own on horsegpt.horse_uses for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.owns_animal(animal_id));

revoke all on horsegpt.member_settings, horsegpt.goals, horsegpt.goal_logs, horsegpt.arena_layouts,
  horsegpt.horse_limits, horsegpt.horse_uses from anon, public;
grant select, insert, update, delete on horsegpt.member_settings, horsegpt.goals, horsegpt.goal_logs,
  horsegpt.arena_layouts, horsegpt.horse_limits, horsegpt.horse_uses to authenticated;

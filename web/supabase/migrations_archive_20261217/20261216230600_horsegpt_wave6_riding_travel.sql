-- Wave 6: riding, tools, travel and AI video (build job F, Dec 16).
-- Undo: supabase/undo/UNDO_20261216230600_horsegpt_wave6_riding_travel.sql
--
-- Adds only. Nothing here touches fleet_ops, mail, public or existing rows.
-- 1. training_logs: split times, where the log came from, the gait split source.
-- 2. rider_goals: a rider's goals (rides a week, minutes, a run time, distance) for streaks and badges.
-- 3. training_plans: a weekly plan of exercises for a horse or rider.
-- 4. arena_designs: arena, course and pattern drawings.
-- 5. travel_stops: horse-friendly overnight stops members add; others see them once listed.
-- 6. barn_cameras: links to a member's own barn camera streams (never public).
-- 7. ai_reviews: AI looks at ride video, gait, hooves, saddle fit, conformation, body condition, breed, markings.
-- 8. emergency_contacts (lockbox): the rider's own emergency people, for the stall card and safety check-in.
-- 9. user_settings.units: US or metric, read and saved by settings_get / settings_set.
-- Every new table: row security on and forced, owner-only unless said otherwise, nothing for anon.

-- ---- 1. training_logs additions ---------------------------------------------
alter table horsegpt.training_logs
  add column if not exists splits_ms int[] check (splits_ms is null or (cardinality(splits_ms) <= 40)),
  add column if not exists source text not null default 'manual'
    check (source in ('manual', 'gps', 'timer', 'import', 'video')),
  add column if not exists event_name text check (event_name is null or char_length(event_name) <= 120);

-- ---- 2. rider_goals ------------------------------------------------------------
create table if not exists horsegpt.rider_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  kind text not null check (kind in ('rides_per_week', 'minutes_per_week', 'run_time', 'distance_month', 'custom')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  target numeric check (target is null or target >= 0),
  starts_on date not null default current_date,
  ends_on date,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
create index if not exists rider_goals_user_idx on horsegpt.rider_goals (user_id, created_at desc);

-- ---- 3. training_plans ---------------------------------------------------------
-- items: [{"day":0-6,"exercise":"key","minutes":20,"note":"..."}]
create table if not exists horsegpt.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  goal text check (goal is null or char_length(goal) <= 300),
  starts_on date not null default current_date,
  weeks smallint not null default 4 check (weeks between 1 and 52),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 60),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists training_plans_user_idx on horsegpt.training_plans (user_id, created_at desc);

-- ---- 4. arena_designs ----------------------------------------------------------
-- items: [{"t":"barrel|jump|cone|pole|letter|marker|line","x":0-1,"y":0-1,"r":deg,"label":"A"}]
create table if not exists horsegpt.arena_designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  kind text not null default 'arena' check (kind in ('arena', 'course', 'pattern', 'dressage')),
  width_m numeric not null default 40 check (width_m between 5 and 400),
  length_m numeric not null default 60 check (length_m between 5 and 400),
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200),
  notes text check (notes is null or char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists arena_designs_user_idx on horsegpt.arena_designs (user_id, updated_at desc);

-- ---- 5. travel_stops -----------------------------------------------------------
-- Members add stops. The adder sees theirs at once; other members see a stop once an admin lists it.
create table if not exists horsegpt.travel_stops (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  city text check (city is null or char_length(city) <= 80),
  state text not null check (state ~ '^[A-Z]{2}$'),
  lat double precision check (lat is null or lat between -90 and 90),
  lng double precision check (lng is null or lng between -180 and 180),
  phone text check (phone is null or phone ~ '^[0-9+() .-]{7,25}$'),
  website text check (website is null or (website ~ '^https://[^ ]+$' and char_length(website) between 11 and 308)),
  stalls int check (stalls is null or stalls between 0 and 2000),
  has_paddocks boolean,
  rig_parking boolean,
  hookups boolean,
  people_lodging boolean,
  price_note text check (price_note is null or char_length(price_note) <= 120),
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'pending' check (status in ('pending', 'listed', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists travel_stops_state_idx on horsegpt.travel_stops (state) where status = 'listed';
create index if not exists travel_stops_created_by_idx on horsegpt.travel_stops (created_by);

-- ---- 6. barn_cameras -----------------------------------------------------------
create table if not exists horsegpt.barn_cameras (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  barn_id uuid references horsegpt.profiles (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  stream_url text not null check (stream_url ~ '^https://[^ ]+$' and char_length(stream_url) between 11 and 508),
  kind text not null default 'page' check (kind in ('hls', 'mjpeg', 'image', 'page')),
  created_at timestamptz not null default now()
);
create index if not exists barn_cameras_created_by_idx on horsegpt.barn_cameras (created_by);
create index if not exists barn_cameras_barn_idx on horsegpt.barn_cameras (barn_id);

-- ---- 7. ai_reviews -------------------------------------------------------------
create table if not exists horsegpt.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  animal_id uuid references horsegpt.animals (id) on delete set null,
  training_log_id uuid references horsegpt.training_logs (id) on delete set null,
  kind text not null check (kind in ('ride', 'gait', 'hoof', 'saddle', 'conformation', 'body_condition', 'breed', 'markings')),
  media_paths text[] not null default '{}' check (cardinality(media_paths) <= 12),
  question text check (question is null or char_length(question) <= 500),
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result) = 'object' and pg_column_size(result) <= 60000),
  model text check (model is null or char_length(model) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists ai_reviews_user_idx on horsegpt.ai_reviews (user_id, created_at desc);
create index if not exists ai_reviews_animal_idx on horsegpt.ai_reviews (animal_id);
create index if not exists ai_reviews_log_idx on horsegpt.ai_reviews (training_log_id);

-- ---- 8. emergency_contacts (lockbox: private phone numbers) ---------------------
create table if not exists horsegpt_lockbox.emergency_contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  relation text check (relation is null or char_length(relation) <= 40),
  phone text not null check (phone ~ '^[0-9+() .-]{7,25}$'),
  sort smallint not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists emergency_contacts_user_idx on horsegpt_lockbox.emergency_contacts (user_id, sort);
alter table horsegpt_lockbox.emergency_contacts enable row level security;
alter table horsegpt_lockbox.emergency_contacts force row level security;
-- no policies, no grants: only the functions below get in.

create or replace function horsegpt.emergency_contacts_list()
returns table (id uuid, name text, relation text, phone text, sort smallint)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.relation, c.phone, c.sort from horsegpt_lockbox.emergency_contacts c
  where c.user_id = (select auth.uid()) order by c.sort, c.created_at;
$$;

create or replace function horsegpt.emergency_contact_save(p_name text, p_phone text, p_relation text default null,
  p_id uuid default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_id is null then
    if (select count(*) from horsegpt_lockbox.emergency_contacts where user_id = v_uid) >= 10 then
      raise exception 'HG_LIMIT: up to 10 emergency contacts' using errcode = '22023';
    end if;
    insert into horsegpt_lockbox.emergency_contacts (user_id, name, phone, relation, sort)
    values (v_uid, btrim(p_name), btrim(p_phone), nullif(btrim(coalesce(p_relation, '')), ''),
            (select coalesce(max(sort), -1) + 1 from horsegpt_lockbox.emergency_contacts where user_id = v_uid))
    returning id into v_id;
  else
    update horsegpt_lockbox.emergency_contacts set name = btrim(p_name), phone = btrim(p_phone),
           relation = nullif(btrim(coalesce(p_relation, '')), '')
     where id = p_id and user_id = v_uid returning id into v_id;
    if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  end if;
  return v_id;
end $$;

create or replace function horsegpt.emergency_contact_remove(p_id uuid)
returns void language sql volatile security definer set search_path = '' as $$
  delete from horsegpt_lockbox.emergency_contacts where id = p_id and user_id = (select auth.uid());
$$;

-- ---- 9. units setting -----------------------------------------------------------
alter table horsegpt_lockbox.user_settings
  add column if not exists units text not null default 'us' check (units in ('us', 'metric'));

drop function if exists horsegpt.settings_get();
create function horsegpt.settings_get()
returns table (custom_instructions text, memory_on boolean, default_job text, sources text[], mode text, language text,
               voice text, read_aloud boolean, look text, morning_news boolean, units text)
language sql stable security definer set search_path = '' as $$
  select s.custom_instructions, coalesce(s.memory_on, true), coalesce(s.default_job, 'quick'),
         coalesce(s.sources, array['web', 'registry', 'records']::text[]), coalesce(s.mode, 'auto'), s.language,
         s.voice, coalesce(s.read_aloud, false), coalesce(s.look, 'light'), coalesce(s.morning_news, false),
         coalesce(s.units, 'us')
  from (select horsegpt_lockbox.my_link() as l) me
  left join horsegpt_lockbox.user_settings s on s.link_id = me.l
  where me.l is not null;
$$;

create or replace function horsegpt.settings_set(p jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_link uuid := horsegpt_lockbox.my_link();
begin
  if v_link is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'HG_BAD_SETTINGS' using errcode = '22023'; end if;
  insert into horsegpt_lockbox.user_settings (link_id) values (v_link) on conflict (link_id) do nothing;
  update horsegpt_lockbox.user_settings s set
    custom_instructions = case when p ? 'custom_instructions' then nullif(btrim(p ->> 'custom_instructions'), '') else s.custom_instructions end,
    memory_on = coalesce((p ->> 'memory_on')::boolean, s.memory_on),
    default_job = coalesce(p ->> 'default_job', s.default_job),
    sources = case when p ? 'sources' then array(select jsonb_array_elements_text(p -> 'sources')) else s.sources end,
    mode = coalesce(p ->> 'mode', s.mode),
    language = case when p ? 'language' then nullif(p ->> 'language', '') else s.language end,
    voice = case when p ? 'voice' then nullif(p ->> 'voice', '') else s.voice end,
    read_aloud = coalesce((p ->> 'read_aloud')::boolean, s.read_aloud),
    look = coalesce(p ->> 'look', s.look),
    morning_news = coalesce((p ->> 'morning_news')::boolean, s.morning_news),
    units = coalesce(p ->> 'units', s.units)
  where s.link_id = v_link;
end $$;

-- ---- row security -----------------------------------------------------------------
do $$ declare t text; begin
  foreach t in array array['rider_goals', 'training_plans', 'arena_designs', 'travel_stops', 'barn_cameras', 'ai_reviews'] loop
    execute format('alter table horsegpt.%I enable row level security', t);
    execute format('alter table horsegpt.%I force row level security', t);
    execute format('revoke all on horsegpt.%I from anon', t);
  end loop;
  foreach t in array array['rider_goals', 'training_plans', 'arena_designs', 'travel_stops'] loop
    execute format('create trigger %I before update on horsegpt.%I for each row execute function horsegpt.touch_updated_at()', t || '_touch', t);
  end loop;
end $$;

-- owner-only tables
create policy rider_goals_own on horsegpt.rider_goals for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy training_plans_own on horsegpt.training_plans for all to authenticated
  using (user_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_see_horse(animal_id, 'training')))
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy arena_designs_own on horsegpt.arena_designs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and horsegpt.is_member());

-- travel stops: own rows always; others' once listed (and not blocked either way)
create policy travel_stops_select on horsegpt.travel_stops for select to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin()
         or (status = 'listed' and horsegpt.is_member() and not horsegpt.blocked_by_me(created_by)));
create policy travel_stops_insert on horsegpt.travel_stops for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member() and status = 'pending');
create policy travel_stops_update on horsegpt.travel_stops for update to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin())
  with check ((created_by = (select auth.uid()) and status = 'pending') or horsegpt.is_admin());
create policy travel_stops_delete on horsegpt.travel_stops for delete to authenticated
  using (created_by = (select auth.uid()) or horsegpt.is_admin());

create or replace function horsegpt.guard_travel_stop_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from horsegpt.travel_stops s
       where s.created_by = new.created_by and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'HG_LIMIT: up to 20 new stops a day' using errcode = '22023';
  end if;
  return new;
end $$;
create trigger travel_stops_limit before insert on horsegpt.travel_stops
  for each row execute function horsegpt.guard_travel_stop_limit();

-- barn cameras: the adder, plus the barn's team when it belongs to a barn
create policy barn_cameras_select on horsegpt.barn_cameras for select to authenticated
  using (created_by = (select auth.uid()) or (barn_id is not null and horsegpt.barn_can(barn_id, 'team')));
create policy barn_cameras_insert on horsegpt.barn_cameras for insert to authenticated
  with check (created_by = (select auth.uid()) and horsegpt.is_member()
              and (barn_id is null or horsegpt.barn_can(barn_id, 'manage')));
create policy barn_cameras_update on horsegpt.barn_cameras for update to authenticated
  using (created_by = (select auth.uid())) with check (created_by = (select auth.uid()));
create policy barn_cameras_delete on horsegpt.barn_cameras for delete to authenticated
  using (created_by = (select auth.uid()) or (barn_id is not null and horsegpt.barn_can(barn_id, 'manage')));

-- AI reviews: the person who asked, plus anyone who can see that horse's training area
create policy ai_reviews_select on horsegpt.ai_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (animal_id is not null and horsegpt.can_see_horse(animal_id, 'training')));
create policy ai_reviews_insert on horsegpt.ai_reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member()
              and (animal_id is null or horsegpt.can_see_horse(animal_id, 'training')));
create policy ai_reviews_delete on horsegpt.ai_reviews for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, update, delete on horsegpt.rider_goals, horsegpt.training_plans, horsegpt.arena_designs,
  horsegpt.travel_stops, horsegpt.barn_cameras to authenticated;
grant select, insert, delete on horsegpt.ai_reviews to authenticated;
grant all on horsegpt.rider_goals, horsegpt.training_plans, horsegpt.arena_designs, horsegpt.travel_stops,
  horsegpt.barn_cameras, horsegpt.ai_reviews to service_role;

revoke all on function horsegpt.emergency_contacts_list(), horsegpt.emergency_contact_save(text, text, text, uuid),
  horsegpt.emergency_contact_remove(uuid), horsegpt.settings_get(), horsegpt.guard_travel_stop_limit() from public, anon;
grant execute on function horsegpt.emergency_contacts_list(), horsegpt.emergency_contact_save(text, text, text, uuid),
  horsegpt.emergency_contact_remove(uuid), horsegpt.settings_get() to authenticated;

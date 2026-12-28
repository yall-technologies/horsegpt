-- Rides, routes and trail reports members can share, with kudos, comments, challenges and route boards. Additive.
-- Undo: supabase/undo/UNDO_20261226215300_horsegpt_riding_sharing.sql
alter table horsegpt.training_logs add column route_id uuid;

-- May the signed-in member see this ride's card? The rider, the horse's people, the rider's linked parent, and members the rider opened it to.
create or replace function horsegpt.ride_open(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.training_logs l where l.id = p_log and (
      l.rider_id = (select auth.uid())
      or horsegpt.guardian_teen_link(l.rider_id) is not null
      or (l.visibility is distinct from 'private' and l.animal_id is not null and horsegpt.can_see_horse(l.animal_id, 'training'))
      or (l.visibility in ('public', 'members') and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id))));
$$;

-- A ride's line without the points inside the rider's hidden zone. Flat-earth distance is close enough at this size.
create or replace function horsegpt._ride_line(p_route jsonb, p_lat double precision, p_lng double precision, p_m integer)
returns jsonb language sql immutable set search_path = '' as $$
  select case when p_route is null or p_lat is null then p_route else jsonb_build_object('type', 'LineString', 'coordinates', coalesce((
    select jsonb_agg(c.v order by c.i) from jsonb_array_elements(p_route -> 'coordinates') with ordinality c(v, i)
    where sqrt(power(((c.v ->> 1)::float8 - p_lat) * 111320, 2) + power(((c.v ->> 0)::float8 - p_lng) * 111320 * cos(radians(p_lat)), 2)) > p_m), '[]'::jsonb)) end;
$$;

create table horsegpt.ride_kudos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (log_id, user_id)
);
comment on table horsegpt.ride_kudos is 'A well done on someone''s ride. One per member per ride.';
alter table horsegpt.ride_kudos enable row level security;
alter table horsegpt.ride_kudos force row level security;
create policy ride_kudos_select on horsegpt.ride_kudos for select to authenticated using (user_id = (select auth.uid()) or horsegpt.ride_open(log_id));
create policy ride_kudos_insert on horsegpt.ride_kudos for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.ride_open(log_id));
create policy ride_kudos_delete on horsegpt.ride_kudos for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_kudos from public, anon, authenticated;
grant select, insert, delete on horsegpt.ride_kudos to authenticated;
grant all on horsegpt.ride_kudos to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_kudos', 'id', '{id}', 'post_media_content', 'ride_kudos', null, null, 'user_id', 'created_by', true, true, 'Kudos on rides')
on conflict (home_table) do nothing;
create trigger ride_kudos_node after delete on horsegpt.ride_kudos for each row execute function core.sync_node_trigger();
create table horsegpt.ride_comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_id uuid not null references horsegpt.training_logs (id) on delete cascade,
  at_ms bigint check (at_ms >= 0),
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
comment on table horsegpt.ride_comments is 'What people say on a ride, about the whole ride or one moment of it. Seen by everyone who can see the ride, the rider''s linked parent included.';
alter table horsegpt.ride_comments enable row level security;
alter table horsegpt.ride_comments force row level security;
create policy ride_comments_select on horsegpt.ride_comments for select to authenticated using (horsegpt.ride_open(log_id) and not horsegpt.blocked_either(user_id));
create policy ride_comments_insert on horsegpt.ride_comments for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.ride_open(log_id));
create policy ride_comments_delete on horsegpt.ride_comments for delete to authenticated using (user_id = (select auth.uid()) or exists (select 1 from horsegpt.training_logs l where l.id = log_id and l.rider_id = (select auth.uid())));
revoke all on horsegpt.ride_comments from public, anon, authenticated;
grant select, insert, delete on horsegpt.ride_comments to authenticated;
grant all on horsegpt.ride_comments to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_comments', 'id', '{id}', 'post_media_content', 'ride_comment', null, 'body', 'user_id', 'created_by', true, true, 'Comments on rides')
on conflict (home_table) do nothing;
create trigger ride_comments_node after delete on horsegpt.ride_comments for each row execute function core.sync_node_trigger();
create index ride_comments_log_idx on horsegpt.ride_comments (log_id, created_at);

-- May the signed-in member see a route or trail report of this rider's? One from a rider under 18 shows only to them and their parent. Its own function, because members can't run the parent and age checks themselves.
create or replace function horsegpt.ride_route_open(p_owner uuid, p_visibility text)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and (horsegpt.guardian_teen_link(p_owner) is not null
    or (p_visibility in ('public', 'members') and horsegpt.account_active(p_owner) and not horsegpt.blocked_either(p_owner) and not horsegpt.is_minor_account(p_owner)));
$$;
revoke all on function horsegpt.ride_route_open(uuid, text) from public, anon, authenticated;
grant execute on function horsegpt.ride_route_open(uuid, text) to authenticated;

create table horsegpt.ride_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  about text check (char_length(about) <= 500),
  line jsonb not null check (jsonb_typeof(line) = 'object' and pg_column_size(line) <= 500000),
  distance_m numeric not null check (distance_m >= 0),
  climb_m numeric check (climb_m >= 0),
  visibility text not null default 'members' check (visibility in ('public', 'members', 'team', 'private')),
  start_lat double precision not null check (start_lat between -90 and 90),
  start_lng double precision not null check (start_lng between -180 and 180),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table horsegpt.ride_routes is 'A route worth riding again: from a ride, a file or drawn by hand.';
alter table horsegpt.ride_routes enable row level security;
alter table horsegpt.ride_routes force row level security;
create policy ride_routes_select on horsegpt.ride_routes for select to authenticated using (user_id = (select auth.uid()) or horsegpt.ride_route_open(user_id, visibility));
create policy ride_routes_insert on horsegpt.ride_routes for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy ride_routes_update on horsegpt.ride_routes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy ride_routes_delete on horsegpt.ride_routes for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_routes from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.ride_routes to authenticated;
grant all on horsegpt.ride_routes to service_role;
create trigger ride_routes_touch before update on horsegpt.ride_routes for each row execute function horsegpt.touch_updated_at();
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_routes', 'id', '{id}', 'place_venue', 'ride_route', null, 'name', 'user_id', 'created_by', true, true, 'Routes riders saved')
on conflict (home_table) do nothing;
create trigger ride_routes_node after delete on horsegpt.ride_routes for each row execute function core.sync_node_trigger();
create index ride_routes_start_idx on horsegpt.ride_routes (start_lat, start_lng);
alter table horsegpt.training_logs add constraint training_logs_route_fkey foreign key (route_id) references horsegpt.ride_routes (id) on delete set null;
create index training_logs_route_idx on horsegpt.training_logs (route_id) where route_id is not null;

create table horsegpt.trail_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  route_id uuid references horsegpt.ride_routes (id) on delete set null,
  place text not null check (char_length(btrim(place)) between 1 and 80),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  words text[] not null check (cardinality(words) between 1 and 10),
  note text check (char_length(note) <= 500),
  seen_on date not null default current_date check (seen_on <= current_date + 1),
  created_at timestamptz not null default now()
);
comment on table horsegpt.trail_reports is 'What a rider found on a trail, on a day. Old ones stop showing after the days Admin sets.';
alter table horsegpt.trail_reports enable row level security;
alter table horsegpt.trail_reports force row level security;
create policy trail_reports_select on horsegpt.trail_reports for select to authenticated using (user_id = (select auth.uid()) or horsegpt.ride_route_open(user_id, 'members'));
create policy trail_reports_insert on horsegpt.trail_reports for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy trail_reports_delete on horsegpt.trail_reports for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.trail_reports from public, anon, authenticated;
grant select, insert, delete on horsegpt.trail_reports to authenticated;
grant all on horsegpt.trail_reports to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('trail_reports', 'id', '{id}', 'place_venue', 'trail_report', null, 'place', 'user_id', 'created_by', true, true, 'Trail conditions riders reported')
on conflict (home_table) do nothing;
create trigger trail_reports_node after delete on horsegpt.trail_reports for each row execute function core.sync_node_trigger();
create index trail_reports_place_idx on horsegpt.trail_reports (seen_on desc, lat, lng);

-- Am I in this challenge? Its own function so the two tables' rules don't loop.
create or replace function horsegpt.in_ride_challenge(p_challenge uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
begin
  return exists (select 1 from horsegpt.ride_challenge_people c where c.challenge_id = p_challenge and c.user_id = (select auth.uid()));
end $$;

create table horsegpt.ride_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  about text check (char_length(about) <= 500),
  measure text not null check (measure in ('rides', 'miles', 'hours', 'days')),
  target numeric check (target > 0),
  starts_on date not null,
  ends_on date not null,
  visibility text not null default 'public' check (visibility in ('public', 'members', 'team', 'private')),
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on <= starts_on + 366)
);
comment on table horsegpt.ride_challenges is 'A challenge riders join: most rides, miles, hours or days between two dates.';
alter table horsegpt.ride_challenges enable row level security;
alter table horsegpt.ride_challenges force row level security;
create policy ride_challenges_select on horsegpt.ride_challenges for select to authenticated using (user_id = (select auth.uid()) or (visibility in ('public', 'members') and horsegpt.is_member() and horsegpt.account_active(user_id) and not horsegpt.blocked_either(user_id)) or horsegpt.in_ride_challenge(id));
create policy ride_challenges_insert on horsegpt.ride_challenges for insert to authenticated with check (user_id = (select auth.uid()) and horsegpt.is_member());
create policy ride_challenges_delete on horsegpt.ride_challenges for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_challenges from public, anon, authenticated;
grant select, insert, delete on horsegpt.ride_challenges to authenticated;
grant all on horsegpt.ride_challenges to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_challenges', 'id', '{id}', 'event_show', 'ride_challenge', null, 'title', 'user_id', 'created_by', true, true, 'Riding challenges')
on conflict (home_table) do nothing;
create trigger ride_challenges_node after delete on horsegpt.ride_challenges for each row execute function core.sync_node_trigger();
create table horsegpt.ride_challenge_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  challenge_id uuid not null references horsegpt.ride_challenges (id) on delete cascade,
  joined_at timestamptz not null default now(),
  unique (challenge_id, user_id)
);
comment on table horsegpt.ride_challenge_people is 'Who joined a challenge.';
alter table horsegpt.ride_challenge_people enable row level security;
alter table horsegpt.ride_challenge_people force row level security;
create policy ride_challenge_people_select on horsegpt.ride_challenge_people for select to authenticated using (user_id = (select auth.uid()) or horsegpt.in_ride_challenge(challenge_id));
create policy ride_challenge_people_delete on horsegpt.ride_challenge_people for delete to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.ride_challenge_people from public, anon, authenticated;
grant select, delete on horsegpt.ride_challenge_people to authenticated;
grant all on horsegpt.ride_challenge_people to service_role;
insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('ride_challenge_people', 'id', '{id}', 'team_role', 'ride_challenge_person', null, null, 'user_id', 'created_by', true, true, 'Who joined a riding challenge')
on conflict (home_table) do nothing;
create trigger ride_challenge_people_node after delete on horsegpt.ride_challenge_people for each row execute function core.sync_node_trigger();

-- May the signed-in member see which horse a ride was on? Riding a horse doesn't open it: one its owner keeps private stays unnamed to everyone who can't see the horse.
create or replace function horsegpt._ride_horse_open(p_animal uuid, p_rider uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_rider = (select auth.uid()) or horsegpt.can_see_horse(p_animal, 'training')
    or exists (select 1 from horsegpt.animals a where a.id = p_animal and a.visibility = 'members' and a.hidden_at is null and not horsegpt.blocked_either(a.owner_id));
$$;

-- One ride as others may see it: no notes, no money. A rider under 18 never shows strangers where they rode, on the line or in their own words.
create or replace function horsegpt.ride_open_card(p_log uuid)
returns table (id uuid, rider_id uuid, rider_name text, horse_name text, animal_id uuid, kind text, day_type text, what text, on_date date, started_at timestamptz,
  minutes integer, distance_m numeric, avg_speed_mps numeric, max_speed_mps numeric, climb_m numeric, gaits jsonb, weather jsonb, how_it_went smallint, visibility text,
  route jsonb, mine boolean, kudos integer, i_gave boolean, comments integer)
language sql stable security definer set search_path = '' as $$
  select l.id, l.rider_id, horsegpt.safe_name(l.rider_id), case when horsegpt._ride_horse_open(l.animal_id, l.rider_id) then coalesce(a.barn_name, a.name) end,
         case when horsegpt._ride_horse_open(l.animal_id, l.rider_id) then l.animal_id end, l.kind, l.day_type,
         case when not horsegpt.is_minor_account(l.rider_id) or l.rider_id = (select auth.uid()) or horsegpt.guardian_teen_link(l.rider_id) is not null
                or (l.animal_id is not null and horsegpt.can_see_horse(l.animal_id, 'training')) then l.what end, l.on_date, l.started_at,
         l.minutes, l.distance_m, l.avg_speed_mps, l.max_speed_mps, l.climb_m, coalesce(l.gait_edit, l.gaits), l.weather, l.how_it_went, l.visibility,
         case when l.rider_id = (select auth.uid()) or horsegpt.guardian_teen_link(l.rider_id) is not null then l.route
              when horsegpt.is_minor_account(l.rider_id) then null
              else horsegpt._ride_line(l.route, p.zone_lat, p.zone_lng, p.zone_m) end,
         l.rider_id = (select auth.uid()),
         (select count(*)::int from horsegpt.ride_kudos k where k.log_id = l.id),
         exists (select 1 from horsegpt.ride_kudos k where k.log_id = l.id and k.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.ride_comments c where c.log_id = l.id)
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id left join horsegpt.ride_prefs p on p.user_id = l.rider_id
  where l.id = p_log and horsegpt.ride_open(p_log);
$$;

-- Rides other members opened, newest first, without the line. p_following: only riders I follow.
create or replace function horsegpt.ride_feed(p_following boolean default false, p_limit integer default 30)
returns table (id uuid, rider_name text, horse_name text, kind text, day_type text, on_date date, minutes integer, distance_m numeric, kudos integer, i_gave boolean, comments integer, mine boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, horsegpt.safe_name(l.rider_id), case when horsegpt._ride_horse_open(l.animal_id, l.rider_id) then coalesce(a.barn_name, a.name) end, l.kind, l.day_type, l.on_date, l.minutes, l.distance_m,
         (select count(*)::int from horsegpt.ride_kudos k where k.log_id = l.id),
         exists (select 1 from horsegpt.ride_kudos k where k.log_id = l.id and k.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.ride_comments c where c.log_id = l.id), l.rider_id = (select auth.uid())
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id
  where horsegpt.is_member() and l.visibility in ('public', 'members') and l.kind <> 'rest'
    and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
    and (not coalesce(p_following, false) or l.rider_id = (select auth.uid()) or horsegpt.follows_member((select auth.uid()), l.rider_id))
  order by l.on_date desc, l.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

create or replace function horsegpt.ride_challenge_join(p_challenge uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); c horsegpt.ride_challenges;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into c from horsegpt.ride_challenges x where x.id = p_challenge for update;
  if not found or horsegpt.blocked_either(c.user_id) or (c.visibility not in ('public', 'members') and c.user_id <> v_me) then raise exception 'HG_NOT_FOUND' using errcode = '42501'; end if;
  if c.ends_on < current_date then raise exception 'HG_OVER: this challenge has ended' using errcode = '22023'; end if;
  if (select count(*) from horsegpt.ride_challenge_people p where p.challenge_id = p_challenge) >= horsegpt.setting_int('ride_challenge_people_max', 200) then
    raise exception 'HG_FULL: % riders at most', horsegpt.setting_int('ride_challenge_people_max', 200) using errcode = '22023';
  end if;
  insert into horsegpt.ride_challenge_people (challenge_id, user_id) values (p_challenge, v_me) on conflict do nothing;
  return true;
end $$;

-- A challenge's board, best first. Rides set to Only me never count. check_it: a ride in it went faster than Admin's limit, so it may be a GPS slip or a truck.
create or replace function horsegpt.ride_challenge_board(p_challenge uuid)
returns table (place integer, rider_name text, have numeric, rides integer, check_it boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  with c as (select * from horsegpt.ride_challenges x where x.id = p_challenge and horsegpt.is_member()
               and (x.user_id = (select auth.uid()) or horsegpt.in_ride_challenge(x.id) or (x.visibility in ('public', 'members') and not horsegpt.blocked_either(x.user_id)))),
  t as (
    select p.user_id, count(l.id)::int as rides,
           case (select c.measure from c) when 'rides' then count(l.id)::numeric when 'miles' then round(coalesce(sum(l.distance_m), 0) / 1609.344, 1)
             when 'hours' then round(coalesce(sum(l.minutes), 0) / 60.0, 1) else count(distinct l.on_date)::numeric end as have,
           coalesce(bool_or(l.max_speed_mps * 2.236936 > horsegpt.setting_int('ride_outlier_mph', 45)), false) as check_it
    from c join horsegpt.ride_challenge_people p on p.challenge_id = c.id
    left join horsegpt.training_logs l on l.rider_id = p.user_id and l.kind not in ('rest', 'fitness') and l.visibility is distinct from 'private' and l.on_date between c.starts_on and c.ends_on
    where horsegpt.account_active(p.user_id) and not horsegpt.blocked_either(p.user_id)
    group by p.user_id)
  select (rank() over (order by t.have desc))::int, horsegpt.safe_name(t.user_id), t.have, t.rides, t.check_it, t.user_id = (select auth.uid())
  from t order by t.have desc, 2 limit 200;
$$;

-- Who rides a route most in the days Admin sets: the first is its local legend. Best time is the quickest finished ride on it.
create or replace function horsegpt.ride_route_board(p_route uuid)
returns table (place integer, rider_name text, rides integer, best_minutes integer, check_it boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  with t as (
    select l.rider_id, count(*)::int as rides, min(l.minutes) as best, coalesce(bool_or(l.max_speed_mps * 2.236936 > horsegpt.setting_int('ride_outlier_mph', 45)), false) as check_it
    from horsegpt.training_logs l
    where l.route_id = p_route and horsegpt.is_member() and l.on_date > current_date - horsegpt.setting_int('ride_legend_days', 90)
      and (l.visibility in ('public', 'members') or l.rider_id = (select auth.uid())) and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
      and exists (select 1 from horsegpt.ride_routes r where r.id = p_route and (r.user_id = (select auth.uid()) or horsegpt.ride_route_open(r.user_id, r.visibility)))
    group by l.rider_id)
  select (rank() over (order by t.rides desc))::int, horsegpt.safe_name(t.rider_id), t.rides, t.best, t.check_it, t.rider_id = (select auth.uid()) from t order by t.rides desc, t.best limit 20;
$$;

revoke all on function horsegpt.ride_open(uuid), horsegpt._ride_line(jsonb, double precision, double precision, integer), horsegpt._ride_horse_open(uuid, uuid), horsegpt.ride_open_card(uuid), horsegpt.ride_feed(boolean, integer),
  horsegpt.in_ride_challenge(uuid), horsegpt.ride_challenge_join(uuid), horsegpt.ride_challenge_board(uuid), horsegpt.ride_route_board(uuid) from public, anon, authenticated;
grant execute on function horsegpt.ride_open(uuid), horsegpt.ride_open_card(uuid), horsegpt.ride_feed(boolean, integer), horsegpt.in_ride_challenge(uuid), horsegpt.ride_challenge_join(uuid),
  horsegpt.ride_challenge_board(uuid), horsegpt.ride_route_board(uuid) to authenticated;

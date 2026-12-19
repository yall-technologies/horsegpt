-- Corral W36 (Phase 3 Track A), S20: map, Local, check-ins, Footsteps and area alerts.
--   checkins (an event, a page or a spot; a note; who sees it, Public by default), footsteps (my own places, a
--   view), my Local spot (social_member_prefs.local_lat/lng, set by me), area_alerts (weather, fire, disease,
--   theft, road, loose horse; yellow or red; a source and an end time; written by admins or a feed) and
--   alert_reads. Distance is plain math (no map extension). Minors' check-ins follow the existing member-tag rule:
--   only people connected to them see them. Admin switches: social_map, social_local, social_checkins,
--   social_alerts, social_alerts_red_takeover. Local radius is an Admin setting.
-- Additive only. Undo: supabase/undo/UNDO_20261219112030_*.sql.

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, label, category, unit) values
  ('social_local_radius_miles', '50'::jsonb, false, false, 'How far Local and area alerts reach from my spot.', 'integer', 1, 500, 'Local: radius', 'Social', 'miles')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('social_map', true, false, 'Map of check-ins and alerts. Off: map hidden.'),
  ('social_local', true, false, 'Local page. Off: Local hidden.'),
  ('social_checkins', true, false, 'Check-ins. Off: no new check-ins; old ones hidden.'),
  ('social_alerts', true, false, 'Area alerts. Off: alerts hidden.'),
  ('social_alerts_red_takeover', true, false, 'Red alerts fill the top of the screen. Off: red shows as a banner only.')
on conflict (key) do nothing;

alter table horsegpt.social_member_prefs add column local_lat double precision check (local_lat between -90 and 90);
alter table horsegpt.social_member_prefs add column local_lng double precision check (local_lng between -180 and 180);
grant insert (local_lat, local_lng), update (local_lat, local_lng) on horsegpt.social_member_prefs to authenticated;

create table horsegpt.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_kind text not null check (place_kind in ('event', 'profile', 'spot')),
  place_id uuid,
  place_name text not null check (char_length(btrim(place_name)) between 1 and 120),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  state text check (state ~ '^[A-Z]{2}$'),
  note text check (char_length(note) <= 500),
  audience text not null default 'everyone' check (audience in ('everyone', 'followers', 'friends', 'only_me')),
  created_at timestamptz not null default now(),
  check ((place_kind = 'spot') = (place_id is null))
);
create index checkins_user on horsegpt.checkins (user_id, created_at desc);
create index checkins_recent on horsegpt.checkins (created_at desc);
create table horsegpt.area_alerts (
  id uuid primary key default gen_random_uuid(),
  state text check (state ~ '^[A-Z]{2}$'),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  radius_miles integer check (radius_miles between 1 and 2000),
  kind text not null check (kind in ('weather', 'fire', 'disease', 'theft', 'road', 'loose_horse', 'other')),
  level text not null default 'yellow' check (level in ('yellow', 'red')),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  body text check (char_length(body) <= 2000),
  source text not null check (char_length(btrim(source)) between 2 and 120),
  source_url text check (source_url ~ '^https://'),
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (state is not null or (lat is not null and lng is not null and radius_miles is not null)),
  check (expires_at > starts_at)
);
create index area_alerts_live on horsegpt.area_alerts (expires_at);
create table horsegpt.alert_reads (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  alert_id uuid not null references horsegpt.area_alerts (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, alert_id)
);
alter table horsegpt.checkins enable row level security;
alter table horsegpt.area_alerts enable row level security;
alter table horsegpt.alert_reads enable row level security;
grant select, insert, delete on horsegpt.checkins to authenticated;
grant select, insert, update on horsegpt.area_alerts to authenticated;
grant select, insert, delete on horsegpt.alert_reads to authenticated;

create function horsegpt.social_flag(p_key text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select coalesce((select f.enabled from horsegpt.feature_flags f where f.key = p_key), true);
$$;
alter function horsegpt.social_flag(text) owner to postgres;
grant execute on function horsegpt.social_flag(text) to authenticated;

create function horsegpt.checkin_visible(p_user uuid, p_audience text) returns boolean
  language sql stable security definer set search_path = '' as $$
  select p_user = (select auth.uid())
      or (horsegpt.is_member() and horsegpt.social_flag('social_checkins') and horsegpt.account_active(p_user)
          and not horsegpt.blocked_either(p_user)
          and (not horsegpt.is_minor_account(p_user) or horsegpt.is_connected((select auth.uid()), p_user))
          and case p_audience
                when 'everyone' then true
                when 'followers' then horsegpt.follows_member((select auth.uid()), p_user)
                when 'friends' then horsegpt.are_friends(p_user, (select auth.uid()))
                else false end);
$$;
alter function horsegpt.checkin_visible(uuid, text) owner to postgres;
grant execute on function horsegpt.checkin_visible(uuid, text) to authenticated;

create policy checkins_select on horsegpt.checkins for select to authenticated using (horsegpt.checkin_visible(user_id, audience));
create policy checkins_insert on horsegpt.checkins for insert to authenticated
  with check (user_id = (select auth.uid()) and horsegpt.is_member() and horsegpt.social_flag('social_checkins'));
create policy checkins_delete on horsegpt.checkins for delete to authenticated using (user_id = (select auth.uid()));
create policy area_alerts_select on horsegpt.area_alerts for select to authenticated
  using (horsegpt.is_admin() or (horsegpt.is_member() and horsegpt.social_flag('social_alerts') and starts_at <= now() and expires_at > now()));
create policy area_alerts_admin_insert on horsegpt.area_alerts for insert to authenticated with check (horsegpt.is_admin());
create policy area_alerts_admin_update on horsegpt.area_alerts for update to authenticated using (horsegpt.is_admin()) with check (horsegpt.is_admin());
create policy alert_reads_owner on horsegpt.alert_reads for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create view horsegpt.footsteps with (security_invoker = true) as
  select c.place_kind, c.place_id, c.place_name, c.state, count(*)::int as visits, max(c.created_at) as last_at,
         avg(c.lat) as lat, avg(c.lng) as lng
  from horsegpt.checkins c where c.user_id = (select auth.uid())
  group by c.place_kind, c.place_id, c.place_name, c.state;
grant select on horsegpt.footsteps to authenticated;

create function horsegpt.miles_between(p_lat1 double precision, p_lng1 double precision, p_lat2 double precision, p_lng2 double precision)
  returns double precision language sql immutable set search_path = '' as $$
  select 3958.8 * 2 * asin(sqrt(power(sin(radians(p_lat2 - p_lat1) / 2), 2)
         + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lng2 - p_lng1) / 2), 2)));
$$;
grant execute on function horsegpt.miles_between(double precision, double precision, double precision, double precision) to authenticated;

-- Where am I for Local: my spot if set, and my home state.
create function horsegpt.my_local_spot() returns table (lat double precision, lng double precision, state text)
  language sql stable security definer set search_path = '' as $$
  select (select p.local_lat from horsegpt.social_member_prefs p where p.user_id = (select auth.uid())),
         (select p.local_lng from horsegpt.social_member_prefs p where p.user_id = (select auth.uid())),
         (select a.residence_state from horsegpt.accounts a where a.user_id = (select auth.uid()));
$$;
alter function horsegpt.my_local_spot() owner to postgres;
grant execute on function horsegpt.my_local_spot() to authenticated;

-- Alerts for my area (my state, or within an alert's own radius of my spot), with read marks.
create function horsegpt.my_area_alerts() returns table (id uuid, kind text, level text, title text, body text, source text,
  source_url text, starts_at timestamptz, expires_at timestamptz, read boolean)
  language sql stable security invoker set search_path = '' as $$
  select a.id, a.kind, a.level, a.title, a.body, a.source, a.source_url, a.starts_at, a.expires_at,
         exists (select 1 from horsegpt.alert_reads r where r.alert_id = a.id and r.user_id = (select auth.uid()))
  from horsegpt.area_alerts a, horsegpt.my_local_spot() s
  where a.starts_at <= now() and a.expires_at > now()
    and ((a.state is not null and a.state = s.state)
         or (a.lat is not null and s.lat is not null and horsegpt.miles_between(a.lat, a.lng, s.lat, s.lng) <= a.radius_miles))
  order by (a.level = 'red') desc, a.starts_at desc;
$$;
grant execute on function horsegpt.my_area_alerts() to authenticated;

-- Check-ins near me (within the Admin's radius of my spot, or in my state when I have no spot).
create function horsegpt.local_checkins(p_limit integer default 30) returns table (id uuid, user_id uuid, place_kind text,
  place_id uuid, place_name text, lat double precision, lng double precision, note text, created_at timestamptz, miles double precision)
  language sql stable security invoker set search_path = '' as $$
  select c.id, c.user_id, c.place_kind, c.place_id, c.place_name, c.lat, c.lng, c.note, c.created_at,
         case when s.lat is not null and c.lat is not null then horsegpt.miles_between(s.lat, s.lng, c.lat, c.lng) end
  from horsegpt.checkins c, horsegpt.my_local_spot() s
  where horsegpt.social_flag('social_local')
    and ((s.lat is not null and c.lat is not null
          and horsegpt.miles_between(s.lat, s.lng, c.lat, c.lng) <= coalesce(horsegpt.social_setting_int('social_local_radius_miles'), 50))
         or (s.lat is null and s.state is not null and c.state = s.state))
  order by c.created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 200));
$$;
grant execute on function horsegpt.local_checkins(integer) to authenticated;

-- "Download my data": what the riding app keeps about a member (riding_my_data): rides, the runs saved in Tools, goals, plans and their units. The lines it adds to the functions the apps share are in 20261226239000.
-- Additive; changes no saved row. Undo: web/supabase/undo/UNDO_20261226215900_horsegpt_riding_joined.sql

-- A long line with about 200 of its points, first to last. Read and counted once: one all-day track can hold thousands of points.
create or replace function horsegpt._line_short(p_line jsonb)
returns jsonb language sql immutable set search_path = '' as $$
  with pts as materialized (
    select c.v, c.i from jsonb_array_elements(case when jsonb_typeof(p_line -> 'coordinates') = 'array' then p_line -> 'coordinates' else '[]'::jsonb end) with ordinality c(v, i)),
  size as materialized (select count(*) n from pts)
  select jsonb_build_object('type', 'LineString', 'points', (select n from size), 'coordinates', coalesce((
    select jsonb_agg(pts.v order by pts.i) from pts, size
    where pts.i = size.n or (pts.i - 1) % greatest(ceil(size.n / 200.0)::int, 1) = 0), '[]'::jsonb));
$$;
revoke all on function horsegpt._line_short(jsonb) from public, anon, authenticated;

-- What the riding app keeps about the signed-in member. Lines are left out or shortened: one ride can hold thousands of points, and the whole download
-- has to fit in one answer. The runs saved in Tools are rides of the kind "run", so they are in "rides".
create or replace function horsegpt.riding_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'rides', coalesce((select jsonb_agg(to_jsonb(x) - 'rider_id' - 'route' || jsonb_build_object('has_line', x.route is not null)) from horsegpt.training_logs x where x.rider_id = v_me), '[]'),
    'riding_goals', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.rider_goals x where x.user_id = v_me), '[]'),
    'training_plans', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.training_plans x where x.user_id = v_me), '[]'),
    'training_plan_days', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.plan_checkins x where x.user_id = v_me), '[]'),
    'ride_heart', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'samples') from horsegpt.ride_heart x where x.user_id = v_me), '[]'),
    'arena_runs', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'path') from horsegpt.ride_runs x where x.user_id = v_me), '[]'),
    'day_tracks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('route', horsegpt._line_short(x.route))) from horsegpt.ride_tracks x where x.user_id = v_me), '[]'),
    'ride_routes', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' || jsonb_build_object('line', horsegpt._line_short(x.line))) from horsegpt.ride_routes x where x.user_id = v_me), '[]'),
    'trail_reports', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.trail_reports x where x.user_id = v_me), '[]'),
    'ride_places', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_places x where x.user_id = v_me), '[]'),
    'ride_markers', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_markers x where x.user_id = v_me), '[]'),
    'ride_devices', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_devices x where x.user_id = v_me), '[]'),
    'ride_lists', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_lists x where x.user_id = v_me), '[]'),
    'ride_settings', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_prefs x where x.user_id = v_me), '[]'),
    'ride_badges', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_awards x where x.user_id = v_me), '[]'),
    'ride_kudos_given', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_kudos x where x.user_id = v_me), '[]'),
    'ride_comments', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_comments x where x.user_id = v_me), '[]'),
    'ride_challenges_started', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_challenges x where x.user_id = v_me), '[]'),
    'ride_challenges_joined', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ride_challenge_people x where x.user_id = v_me), '[]'),
    'live_links', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id' - 'token') from horsegpt.ride_live_links x where x.user_id = v_me), '[]'),
    'units_choice', horsegpt.units_saved(),
    'measures_and_home_barn', (select jsonb_build_object('weight_unit', x.weight_unit, 'height_unit', x.height_unit, 'distance_unit', x.distance_unit, 'temp_unit', x.temp_unit, 'barn_label', x.barn_label, 'barn_lat', x.barn_lat, 'barn_lon', x.barn_lon) from horsegpt.member_settings x where x.user_id = v_me),
    'rides_note', 'The full line and heart rate of a ride are in its own file: open the ride and tap Download. Long tracks and saved routes have a shortened line here.');
end $$;
revoke all on function horsegpt.riding_my_data() from public, anon, authenticated;

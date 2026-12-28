-- The video app together with the apps before it.
-- 1) "Download my data" holds what the video app keeps about a member (video_my_data).
-- 2) A filmed run is also a line in the training log, so Riding's shared-ride card, list and boards follow who may open the run.
-- 3) Only the rider moves the log of a filmed run to another horse. Putting two copies of a horse together still moves it.
-- 4) A plain ride takes a video from the horse's care files again; a filmed run takes only its rider's own. Video's file addresses follow the plain address rule.
-- The lines it adds to the functions the apps share are in 20261226239000. The rest of each function is unchanged. Changes no saved row. Undo: web/supabase/undo/UNDO_20261226235900_horsegpt_video_joined.sql

-- What the video app keeps about the signed-in member. Other people's words on their runs are not theirs to download; who moved a crossing is said only as "by me".
create or replace function horsegpt.video_my_data() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid());
begin
  if v_me is null then return '{}'; end if;
  return jsonb_build_object(
    'filmed_runs', coalesce((select jsonb_agg(to_jsonb(x) - array['owner_id', 'audience_by', 'hidden_by'] || jsonb_build_object('crossings',
        (select jsonb_agg(to_jsonb(k) - array['id', 'run_id', 'edited_by'] order by k.at_ms) from horsegpt.video_run_marks k where k.run_id = x.id))) from horsegpt.video_runs x where x.owner_id = v_me), '[]'),
    'filmed_run_changes', coalesce((select jsonb_agg(to_jsonb(x) - 'by_user' || jsonb_build_object('by_me', x.by_user is not distinct from v_me)) from horsegpt.video_mark_edits x
        where x.by_user = v_me or exists (select 1 from horsegpt.video_runs r where r.id = x.run_id and r.owner_id = v_me)), '[]'),
    'filmed_run_ai_notes', coalesce((select jsonb_agg(to_jsonb(x) - 'asked_by') from horsegpt.video_run_notes x where x.asked_by = v_me), '[]'),
    'filmed_run_reports', coalesce((select jsonb_agg(to_jsonb(x) - array['reporter', 'closed_by']) from horsegpt.video_run_reports x where x.reporter = v_me), '[]'),
    'video_comments', coalesce((select jsonb_agg(to_jsonb(x) - 'author_id') from horsegpt.video_comments x where x.author_id = v_me), '[]'),
    'video_coaches', coalesce((select jsonb_agg(to_jsonb(x) - array['owner_id', 'coach_id'] || jsonb_build_object('coach', horsegpt.display_name(x.coach_id))) from horsegpt.video_shares x where x.owner_id = v_me), '[]'),
    'video_clips_claimed', coalesce((select jsonb_agg(to_jsonb(x) - 'claimed_by') from horsegpt.video_clips x where x.claimed_by = v_me), '[]'),
    'photo_and_video_looks', coalesce((select jsonb_agg(to_jsonb(x) - 'user_id') from horsegpt.ai_reviews x where x.user_id = v_me), '[]'));
end $$;
revoke all on function horsegpt.video_my_data() from public, anon, authenticated;

-- A filmed run its rider keeps to themselves, or that staff took down, never counts on a board.
create or replace function horsegpt.video_log_private(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.video_runs r where r.log_id = p_log and (r.audience = 'only_me' or r.hidden_at is not null));
$$;
revoke all on function horsegpt.video_log_private(uuid) from public, anon, authenticated;

-- Which of these training logs are filmed runs I may open, for the ride log and the saved runs list. Their rows are the rider's own.
create or replace function horsegpt.video_logs_filmed(p_logs uuid[])
returns setof uuid language sql stable security definer set search_path = '' as $$
  select r.log_id from horsegpt.video_runs r where r.log_id = any(p_logs[1:500]) and horsegpt.video_run_open(r.id);
$$;
revoke all on function horsegpt.video_logs_filmed(uuid[]) from public, anon, authenticated;
grant execute on function horsegpt.video_logs_filmed(uuid[]) to authenticated;

-- Riding's own four, each with one more condition.
create or replace function horsegpt.ride_open(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.training_logs l where l.id = p_log and not horsegpt.video_log_locked(l.id) and (
      l.rider_id = (select auth.uid())
      or horsegpt.guardian_teen_link(l.rider_id) is not null
      or (l.visibility is distinct from 'private' and l.animal_id is not null and horsegpt.can_see_horse(l.animal_id, 'training'))
      or (l.visibility in ('public', 'members') and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id))));
$$;

create or replace function horsegpt.ride_feed(p_following boolean default false, p_limit integer default 30)
returns table (id uuid, rider_name text, horse_name text, kind text, day_type text, on_date date, minutes integer, distance_m numeric, kudos integer, i_gave boolean, comments integer, mine boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, horsegpt.safe_name(l.rider_id), case when horsegpt._ride_horse_open(l.animal_id, l.rider_id) then coalesce(a.barn_name, a.name) end, l.kind, l.day_type, l.on_date, l.minutes, l.distance_m,
         (select count(*)::int from horsegpt.ride_kudos k where k.log_id = l.id),
         exists (select 1 from horsegpt.ride_kudos k where k.log_id = l.id and k.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.ride_comments c where c.log_id = l.id), l.rider_id = (select auth.uid())
  from horsegpt.training_logs l left join horsegpt.animals a on a.id = l.animal_id
  where horsegpt.is_member() and l.visibility in ('public', 'members') and l.kind <> 'rest' and not horsegpt.video_log_locked(l.id)
    and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
    and (not coalesce(p_following, false) or l.rider_id = (select auth.uid()) or horsegpt.follows_member((select auth.uid()), l.rider_id))
  order by l.on_date desc, l.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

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
    left join horsegpt.training_logs l on l.rider_id = p.user_id and l.kind not in ('rest', 'fitness') and l.visibility is distinct from 'private' and not horsegpt.video_log_private(l.id) and l.on_date between c.starts_on and c.ends_on
    where horsegpt.account_active(p.user_id) and not horsegpt.blocked_either(p.user_id)
    group by p.user_id)
  select (rank() over (order by t.have desc))::int, horsegpt.safe_name(t.user_id), t.have, t.rides, t.check_it, t.user_id = (select auth.uid())
  from t order by t.have desc, 2 limit 200;
$$;

create or replace function horsegpt.ride_route_board(p_route uuid)
returns table (place integer, rider_name text, rides integer, best_minutes integer, check_it boolean, me boolean)
language sql stable security definer set search_path = '' as $$
  with t as (
    select l.rider_id, count(*)::int as rides, min(l.minutes) as best, coalesce(bool_or(l.max_speed_mps * 2.236936 > horsegpt.setting_int('ride_outlier_mph', 45)), false) as check_it
    from horsegpt.training_logs l
    where l.route_id = p_route and not horsegpt.video_log_locked(l.id) and horsegpt.is_member() and l.on_date > current_date - horsegpt.setting_int('ride_legend_days', 90)
      and (l.visibility in ('public', 'members') or l.rider_id = (select auth.uid())) and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
      and exists (select 1 from horsegpt.ride_routes r where r.id = p_route and (r.user_id = (select auth.uid()) or horsegpt.ride_route_open(r.user_id, r.visibility)))
    group by l.rider_id)
  select (rank() over (order by t.rides desc))::int, horsegpt.safe_name(t.rider_id), t.rides, t.best, t.check_it, t.rider_id = (select auth.uid()) from t order by t.rides desc, t.best limit 20;
$$;

-- The log of a filmed run stays on the horse its rider chose.
-- Runs as the caller on purpose: the app's own functions (putting two copies of a horse together, changing a run) are not held to this.
create or replace function horsegpt.guard_run_horse()
returns trigger language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') and old.rider_id is distinct from (select auth.uid()) and horsegpt.video_log_is_run(old.id) then
    raise exception 'HG_NOT_YOURS: only its rider moves a filmed run to another horse' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function horsegpt.guard_run_horse() from public, anon, authenticated;
create trigger training_logs_run_horse before update of animal_id on horsegpt.training_logs for each row
  when (new.animal_id is distinct from old.animal_id) execute function horsegpt.guard_run_horse();

-- The ride log's own rule (training_logs_video_attach) already refuses another member's file on any ride, and lets a horse's care files in.
-- So Video's stricter rule, only the rider's own file, is kept for filmed runs alone.
create or replace function horsegpt.guard_training_video()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.video_path is not null and new.video_path is distinct from old.video_path and horsegpt.video_log_is_run(old.id)
     and new.video_path not like new.rider_id::text || '/%' and new.video_path not like 'user/' || new.rider_id::text || '/%' then
    raise exception 'HG_NOT_YOUR_VIDEO: add a video you sent yourself' using errcode = '42501';
  end if;
  -- A filmed run keeps its film: only its rider takes it off. The database's own clean-up has nobody signed in.
  if tg_op = 'UPDATE' and new.video_path is null and old.video_path is not null and (select auth.uid()) is distinct from old.rider_id
     and (select auth.uid()) is not null and horsegpt.video_log_is_run(old.id) then
    raise exception 'HG_NOT_YOURS: only its rider can take the video off a filmed run' using errcode = '42501';
  end if;
  return new;
end $$;

-- The same plain address rule every other saved file has: no step up a folder.
alter table horsegpt.video_runs add constraint video_runs_plain_path check (horsegpt.plain_path(poster_path));
alter table horsegpt.video_comments add constraint video_comments_plain_path check (horsegpt.plain_path(voice_path));

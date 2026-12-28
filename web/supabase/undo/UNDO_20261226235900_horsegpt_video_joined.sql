-- Undo of 20261226235900: run it after the undo of 20261226239000, which puts the shared functions back. No saved row changes.
alter table horsegpt.video_comments drop constraint video_comments_plain_path;
alter table horsegpt.video_runs drop constraint video_runs_plain_path;
create or replace function horsegpt.guard_training_video()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.video_path is not null and (tg_op = 'INSERT' or new.video_path is distinct from old.video_path)
     and new.video_path not like new.rider_id::text || '/%' and new.video_path not like 'user/' || new.rider_id::text || '/%' then
    raise exception 'HG_NOT_YOUR_VIDEO: add a video you sent yourself' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists training_logs_run_horse on horsegpt.training_logs;
drop function if exists horsegpt.guard_run_horse();
create or replace function horsegpt.ride_open(p_log uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.is_member() and exists (
    select 1 from horsegpt.training_logs l where l.id = p_log and (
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
  where horsegpt.is_member() and l.visibility in ('public', 'members') and l.kind <> 'rest'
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
    left join horsegpt.training_logs l on l.rider_id = p.user_id and l.kind not in ('rest', 'fitness') and l.visibility is distinct from 'private' and l.on_date between c.starts_on and c.ends_on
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
    where l.route_id = p_route and horsegpt.is_member() and l.on_date > current_date - horsegpt.setting_int('ride_legend_days', 90)
      and (l.visibility in ('public', 'members') or l.rider_id = (select auth.uid())) and horsegpt.account_active(l.rider_id) and not horsegpt.blocked_either(l.rider_id)
      and exists (select 1 from horsegpt.ride_routes r where r.id = p_route and (r.user_id = (select auth.uid()) or horsegpt.ride_route_open(r.user_id, r.visibility)))
    group by l.rider_id)
  select (rank() over (order by t.rides desc))::int, horsegpt.safe_name(t.rider_id), t.rides, t.best, t.check_it, t.rider_id = (select auth.uid()) from t order by t.rides desc, t.best limit 20;
$$;
drop function if exists horsegpt.video_logs_filmed(uuid[]);
drop function if exists horsegpt.video_log_private(uuid);

drop function if exists horsegpt.video_my_data();

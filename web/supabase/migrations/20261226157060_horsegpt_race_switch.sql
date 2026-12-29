-- The off switch of Race picks (app_racing_fan in Admin) really closes it in the database. Changes no saved row.
-- Undo: web/supabase/undo/UNDO_20261226157060_horsegpt_race_switch.sql
-- Off: no member reads or writes a race, a pick, points, a league or a fan game, by any road. Everything saved is kept and comes back when it is on again.
-- Still working while it is off, on purpose: a show saving its entries and results, "Download my data", and deleting an account.
create policy race_cards_switch on horsegpt.race_cards as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_entries_switch on horsegpt.race_entries as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_picks_switch on horsegpt.race_picks as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_players_switch on horsegpt.race_players as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_scores_switch on horsegpt.race_scores as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_confirms_switch on horsegpt.race_confirms as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_votes_switch on horsegpt.race_votes as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy race_leagues_switch on horsegpt.race_leagues as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy fantasy_picks_switch on horsegpt.fantasy_picks as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
create policy fan_scores_switch on horsegpt.fan_scores as restrictive for all to authenticated using ((select horsegpt.race_on())) with check ((select horsegpt.race_on()));
-- race_league_seats needs none: no member can reach it.

-- The older fan games read past the row rules, so each one asks for itself. Word for word as they were, with the switch added.
-- One more change: the stable board asks race_player_open, like every other board, so "Only me" and "Friends" count there too.
CREATE OR REPLACE FUNCTION horsegpt.fan_score_set(p_result uuid, p_score numeric)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); r horsegpt.results%rowtype;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  if not horsegpt.result_visible(p_result) then raise exception 'HG_NOT_FOUND: that run is not here' using errcode = '22023'; end if;
  select * into r from horsegpt.results where id = p_result;
  if r.status in ('official', 'corrected') and r.score is not null
     and exists (select 1 from horsegpt.fan_scores s where s.user_id = v_me and s.result_id = p_result) then
    raise exception 'HG_LOCKED: the official score is posted; your score is locked' using errcode = '22023';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000 then raise exception 'HG_BAD_SCORE: enter a score from 0 to 1000' using errcode = '22023'; end if;
  if not horsegpt.is_admin() and (select count(*) from horsegpt.fan_scores s
       where s.user_id = v_me and s.updated_at > now() - interval '1 day') >= horsegpt.setting_int('fan_scores_per_day', 500) then
    raise exception 'HG_RATE_LIMIT: % a day; try again tomorrow', horsegpt.setting_int('fan_scores_per_day', 500) using errcode = '54000';
  end if;
  insert into horsegpt.fan_scores (user_id, result_id, class_id, score) values (v_me, p_result, r.class_id, round(p_score, 2))
  on conflict (user_id, result_id) do update set score = excluded.score;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.fantasy_pick(p_event uuid, p_horse text, p_rider text DEFAULT NULL::text, p_remove boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_me uuid := (select auth.uid()); e horsegpt.events%rowtype; v_key text := horsegpt.pick_key(p_horse, p_rider); v_n int;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select * into e from horsegpt.events where id = p_event;
  if not found or not horsegpt.can_view_event(p_event) then raise exception 'HG_NOT_FOUND: that event is not here' using errcode = '22023'; end if;
  if e.starts_on <= current_date or e.status <> 'published' then
    raise exception 'HG_PICKS_CLOSED: picks close when the event starts' using errcode = '22023';
  end if;
  if p_remove then
    delete from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key;
  else
    if not exists (select 1 from horsegpt.fantasy_field(p_event) ff where ff.pick_key = v_key) then
      raise exception 'HG_NOT_IN_FIELD: pick a horse and rider entered in this event' using errcode = '22023';
    end if;
    if (select count(*) from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event) >= horsegpt.setting_int('fantasy_picks_max', 5)
       and not exists (select 1 from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event and f.pick_key = v_key) then
      raise exception 'HG_PICKS_FULL: % picks an event; take one off first', horsegpt.setting_int('fantasy_picks_max', 5) using errcode = '22023';
    end if;
    insert into horsegpt.fantasy_picks (user_id, event_id, horse_name, rider_name, pick_key)
    values (v_me, p_event, btrim(p_horse), nullif(btrim(coalesce(p_rider, '')), ''), v_key)
    on conflict (user_id, event_id, pick_key) do nothing;
  end if;
  select count(*)::int into v_n from horsegpt.fantasy_picks f where f.user_id = v_me and f.event_id = p_event;
  return v_n;
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.fantasy_leaderboard(p_event uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(place integer, display_name text, points integer, picks integer, is_me boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with players as (
    select f.user_id, count(*)::int n from horsegpt.fantasy_picks f
    where f.event_id = p_event and horsegpt.race_on() and horsegpt.can_view_event(p_event) and horsegpt.race_player_open(f.user_id)
    group by f.user_id),
  scored as (select p.user_id, p.n, horsegpt._fantasy_total(p.user_id, p_event) pts from players p)
  select (rank() over (order by s.pts desc))::int, horsegpt.safe_name(s.user_id), s.pts, s.n, s.user_id = (select auth.uid())
  from scored s
  order by s.pts desc, s.user_id = (select auth.uid()) desc
  limit greatest(1, least(coalesce(p_limit, 100), 500));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.fan_classes(p_event uuid)
 RETURNS TABLE(class_id uuid, name text, discipline text, runs integer, scored_by_me integer, official_posted integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select c.id, c.name, c.discipline,
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and horsegpt.result_visible(r.id)),
         (select count(*)::int from horsegpt.fan_scores s where s.class_id = c.id and s.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.class_id = c.id and r.status in ('official', 'corrected')
            and r.score is not null and horsegpt.result_visible(r.id))
  from horsegpt.classes c
  where c.event_id = p_event and horsegpt.race_on() and horsegpt.can_view_event(p_event) and c.show_on_horsegpt and c.revoked_at is null
  order by c.sort, c.name;
$function$;
CREATE OR REPLACE FUNCTION horsegpt.fan_events(p_limit integer DEFAULT 40)
 RETURNS TABLE(id uuid, name text, slug text, starts_on date, ends_on date, city text, state text, status text, picks_open boolean, my_picks integer, results_in integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select e.id, e.name, e.slug, e.starts_on, e.ends_on, e.city, e.state, e.status,
         e.starts_on > current_date and e.status = 'published',
         (select count(*)::int from horsegpt.fantasy_picks f where f.event_id = e.id and f.user_id = (select auth.uid())),
         (select count(*)::int from horsegpt.results r where r.event_id = e.id and r.status in ('official', 'corrected')
            and horsegpt.result_visible(r.id))
  from horsegpt.events e
  where horsegpt.race_on() and e.status <> 'draft' and e.status <> 'cancelled' and horsegpt.can_view_event(e.id)
    and e.starts_on between current_date - 30 and current_date + 90
  order by abs(e.starts_on - current_date), e.starts_on
  limit greatest(1, least(coalesce(p_limit, 40), 100));
$function$;
CREATE OR REPLACE FUNCTION horsegpt.fantasy_field(p_event uuid)
 RETURNS TABLE(horse_name text, rider_name text, pick_key text, classes text, picked boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with pool as (
    select en.horse_name h, en.rider_name rd, c.name cn
    from horsegpt.entries en join horsegpt.classes c on c.id = en.class_id
    where en.event_id = p_event and en.status not in ('scratched', 'cancelled') and en.horse_name is not null
      and c.show_on_horsegpt and c.revoked_at is null and horsegpt.rider_visible(en.rider_profile_id)
      and not horsegpt.is_suppressed('horse_name', en.horse_name) and not horsegpt.is_suppressed('rider_name', en.rider_name)
      and not horsegpt.is_suppressed('rider_profile', en.rider_profile_id::text)
    union all
    select r.horse_name, r.rider_name, c.name
    from horsegpt.results r join horsegpt.classes c on c.id = r.class_id
    where r.event_id = p_event and r.horse_name is not null and horsegpt.result_visible(r.id)),
  grouped as (
    select min(p.h) h, min(p.rd) rd, horsegpt.pick_key(p.h, p.rd) k, string_agg(distinct p.cn, ', ') cls
    from pool p
    where horsegpt.race_on() and horsegpt.can_view_event(p_event)
    group by horsegpt.pick_key(p.h, p.rd))
  select g.h, g.rd, g.k, g.cls,
         exists (select 1 from horsegpt.fantasy_picks f where f.event_id = p_event and f.user_id = (select auth.uid())
                 and f.pick_key = g.k)
  from grouped g
  order by g.h
  limit 500;
$function$;
CREATE OR REPLACE FUNCTION horsegpt.fantasy_my_picks(p_event uuid)
 RETURNS TABLE(horse_name text, rider_name text, pick_key text, points integer, runs integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select f.horse_name, f.rider_name, f.pick_key,
         coalesce((select sum(horsegpt.fantasy_points(r.place, r.no_time_code))::int from horsegpt.results r
                   where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
                     and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id)), 0),
         (select count(*)::int from horsegpt.results r
           where r.event_id = f.event_id and horsegpt.pick_key(r.horse_name, r.rider_name) = f.pick_key
             and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id))
  from horsegpt.fantasy_picks f
  where horsegpt.race_on() and f.user_id = (select auth.uid()) and f.event_id = p_event
  order by f.created_at;
$function$;
CREATE OR REPLACE FUNCTION horsegpt.fan_class_board(p_class uuid)
 RETURNS TABLE(result_id uuid, run_order integer, horse_name text, rider_name text, my_score numeric, official_score numeric, official boolean, fan_avg numeric, fans integer, place integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select r.id, r.run_order, r.horse_name, r.rider_name,
         (select s.score from horsegpt.fan_scores s where s.result_id = r.id and s.user_id = (select auth.uid())),
         case when r.status in ('official', 'corrected') then r.score end,
         r.status in ('official', 'corrected') and r.score is not null,
         case when (select count(*) from horsegpt.fan_scores s where s.result_id = r.id) >= 3
              then (select round(avg(s.score), 2) from horsegpt.fan_scores s where s.result_id = r.id) end,
         (select count(*)::int from horsegpt.fan_scores s where s.result_id = r.id),
         case when r.status in ('official', 'corrected') then r.place end
  from horsegpt.results r
  where horsegpt.race_on() and r.class_id = p_class and horsegpt.result_visible(r.id)
  order by r.run_order nulls last, r.place nulls last, r.horse_name
  limit 500;
$function$;

-- Undo of 20261226010200_horsegpt_draw_day.sql. Put the older web version back first.
CREATE OR REPLACE FUNCTION horsegpt.producer_draw_class(p_class uuid, p_min_gap integer DEFAULT 3, p_seconds_per_run integer DEFAULT NULL::integer, p_drag_every integer DEFAULT NULL::integer, p_drag_minutes integer DEFAULT 10)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c horsegpt.classes%rowtype; v_ids uuid[]; v_keys text[]; v_out uuid[] := '{}'; v_recent text[] := '{}';
        v_pick int; i int; v_gap int := greatest(1, coalesce(p_min_gap, 1)); v_best int; v_left int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select coalesce(array_agg(x.id order by x.r), '{}'), coalesce(array_agg(x.k order by x.r), '{}') into v_ids, v_keys
  from (select en.id, coalesce(en.rider_profile_id::text, en.entrant_id::text) k, random() r
        from horsegpt.entries en where en.class_id = p_class and en.status not in ('scratched', 'cancelled')) x;
  while coalesce(array_length(v_ids, 1), 0) > 0 loop
    -- among entries whose rider has not run in the last (gap - 1) slots, take the rider with the most horses left
    v_pick := null; v_best := -1;
    for i in 1 .. array_length(v_ids, 1) loop
      if not (v_keys[i] = any (v_recent)) then
        v_left := (select count(*) from unnest(v_keys) k where k = v_keys[i]);
        if v_left > v_best then v_pick := i; v_best := v_left; end if;
      end if;
    end loop;
    v_pick := coalesce(v_pick, 1);
    v_out := v_out || v_ids[v_pick];
    v_recent := v_recent || v_keys[v_pick];
    if array_length(v_recent, 1) > v_gap - 1 then v_recent := v_recent[array_length(v_recent, 1) - (v_gap - 1) + 1 :]; end if;
    if v_gap = 1 then v_recent := '{}'; end if;
    v_ids := v_ids[1 : v_pick - 1] || v_ids[v_pick + 1 :];
    v_keys := v_keys[1 : v_pick - 1] || v_keys[v_pick + 1 :];
  end loop;
  update horsegpt.entries en
     set draw_position = o.pos,
         drag_before = coalesce(p_drag_every > 0 and o.pos > 1 and (o.pos - 1) % p_drag_every = 0, false),
         ride_at = case when c.starts_at is not null and p_seconds_per_run is not null then
           c.starts_at + make_interval(secs => (o.pos - 1) * p_seconds_per_run
             + case when coalesce(p_drag_every, 0) > 0 then ((o.pos - 1) / p_drag_every) * coalesce(p_drag_minutes, 10) * 60 else 0 end)
           else en.ride_at end
    from unnest(v_out) with ordinality as o(eid, pos)
   where en.id = o.eid;
  update horsegpt.classes set status = 'drawn' where id = p_class and status in ('open', 'closed');
  return coalesce(array_length(v_out, 1), 0);
end $function$;
CREATE OR REPLACE FUNCTION horsegpt.office_save_run(p_entry uuid, p_time_seconds numeric, p_time_text text DEFAULT NULL::text, p_no_time_code text DEFAULT NULL::text, p_score numeric DEFAULT NULL::numeric, p_points numeric DEFAULT NULL::numeric, p_client_uuid uuid DEFAULT NULL::uuid, p_device text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare en horsegpt.entries%rowtype; ev horsegpt.events%rowtype; v_id uuid; v_scorer boolean; v_prev horsegpt.results%rowtype;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not found then raise exception 'HG_ENTRY_GONE: this entry was removed; refresh the draw' using errcode = 'P0002'; end if;
  if not horsegpt.can_run_event(en.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_client_uuid is not null then
    select r.id into v_id from horsegpt.results r where r.client_uuid = p_client_uuid;
    if v_id is not null then return v_id; end if;
  end if;
  select * into ev from horsegpt.events where id = en.event_id;
  v_scorer := horsegpt.is_event_scorer(en.event_id);
  select * into v_prev from horsegpt.results r where r.entry_id = p_entry and r.status in ('unofficial', 'official', 'corrected')
   order by r.created_at desc limit 1 for update;
  if v_prev.id is not null then
    if v_prev.recorded_by_scorer and not v_scorer then
      raise exception 'HG_SCORER_WINS: the official scorer already saved this run' using errcode = '40001';
    end if;
    update horsegpt.results
       set time_seconds = p_time_seconds, time_text = coalesce(p_time_text, p_time_seconds::text), no_time_code = p_no_time_code,
           score = p_score, points = p_points, recorded_by = (select auth.uid()), recorded_device = left(p_device, 80),
           recorded_by_scorer = v_scorer, status = 'unofficial'
     where id = v_prev.id;
    return v_prev.id;
  end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id,
    registry_horse_id, rider_name, rider_profile_id, time_seconds, time_text, no_time_code, score, points, status, recorded_by,
    recorded_device, recorded_by_scorer, client_uuid)
  values (en.event_id, en.class_id, en.id, ev.data_source_id, en.back_number, en.draw_position,
    coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id,
    p_time_seconds, coalesce(p_time_text, p_time_seconds::text), p_no_time_code, p_score, p_points, 'unofficial',
    (select auth.uid()), left(p_device, 80), v_scorer, p_client_uuid)
  returning id into v_id;
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
  return v_id;
end $function$;
delete from core.node_sources where home_table in ('class_draws', 'run_scores');
drop table if exists horsegpt.run_scores;
drop table if exists horsegpt.class_draws;
alter table horsegpt.classes drop column if exists draw_gap, drop column if exists pace_seconds, drop column if exists drag_every, drop column if exists drag_minutes, drop column if exists score_rule, drop column if exists judges;
alter table horsegpt.entries drop column if exists buddy_group, drop column if exists scratch_reason;
drop function if exists horsegpt.class_ride_times(uuid,timestamp with time zone);
drop function if exists horsegpt.class_draw_log(uuid,text,text,text);
drop function if exists horsegpt.draw_move(uuid,integer,text);
drop function if exists horsegpt.draw_together(uuid[],boolean);
drop function if exists horsegpt.draw_tell(uuid);
drop function if exists horsegpt.can_run_event_as(uuid,uuid);
drop function if exists horsegpt.back_numbers_give(uuid,text,integer);
drop function if exists horsegpt.entry_scratch(uuid,text);
drop function if exists horsegpt.judge_score_save(uuid,integer,numeric);
drop function if exists horsegpt.announcer_list(uuid);
drop function if exists horsegpt.board_extras(uuid);

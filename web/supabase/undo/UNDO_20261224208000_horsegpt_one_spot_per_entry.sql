-- Undo 20261224208000: the draw and the entry guard as they were, and no one-spot rule. No entry changes.
alter table horsegpt.entries drop constraint if exists entries_one_spot;

CREATE OR REPLACE FUNCTION horsegpt.guard_entries()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c horsegpt.classes%rowtype; e horsegpt.events%rowtype; v_runner boolean; v_n int;
begin
  select * into c from horsegpt.classes where id = new.class_id;
  select * into e from horsegpt.events where id = new.event_id;
  if c.event_id is distinct from new.event_id then
    raise exception 'HG_BAD_CLASS: that class is not in this event' using errcode = '22023';
  end if;
  v_runner := horsegpt.can_staff_event(new.event_id);
  if tg_op = 'INSERT' then
    if not v_runner then
      if e.status not in ('published', 'live') or c.status <> 'open'
         or (e.entries_open_at is not null and now() < e.entries_open_at)
         or (e.entries_close_at is not null and now() > e.entries_close_at) then
        raise exception 'HG_ENTRIES_CLOSED: entries are not open for this class' using errcode = '22023';
      end if;
      new.status := 'pending';
      new.back_number := null; new.draw_position := null; new.ride_at := null; new.drag_before := false;
      new.checked_in_at := null; new.scratched_at := null;
    end if;
    new.fee_cents := c.entry_fee_cents;
    if c.max_horses_per_rider is not null then
      select count(*) into v_n from horsegpt.entries x
      where x.class_id = new.class_id and x.status not in ('scratched', 'cancelled')
        and coalesce(x.rider_profile_id::text, x.entrant_id::text) = coalesce(new.rider_profile_id::text, new.entrant_id::text);
      if v_n >= c.max_horses_per_rider then
        raise exception 'HG_MAX_HORSES: % horses per rider in this class', c.max_horses_per_rider using errcode = '22023';
      end if;
    end if;
  else
    if new.event_id is distinct from old.event_id or new.class_id is distinct from old.class_id
       or (new.entrant_id is distinct from old.entrant_id
           and not (new.entrant_id is null and not exists (select 1 from auth.users u where u.id = old.entrant_id))) or new.fee_cents is distinct from old.fee_cents then
      raise exception 'That field cannot be changed' using errcode = '42501';
    end if;
    if not v_runner then
      if new.back_number is distinct from old.back_number or new.draw_position is distinct from old.draw_position
         or new.ride_at is distinct from old.ride_at or new.drag_before is distinct from old.drag_before
         or new.checked_in_at is distinct from old.checked_in_at
         or (new.status is distinct from old.status and not (new.status in ('scratched', 'cancelled')
             and old.status in ('pending', 'entered', 'paid'))) then
        raise exception 'HG_OFFICE_ONLY: only the show office can change that' using errcode = '42501';
      end if;
    end if;
    if new.status = 'scratched' and old.status <> 'scratched' then new.scratched_at := now(); end if;
    if new.status = 'checked_in' and old.status <> 'checked_in' then new.checked_in_at := now(); end if;
  end if;
  if new.partner_entry_id is not null and not exists (
      select 1 from horsegpt.entries p where p.id = new.partner_entry_id and p.class_id = new.class_id and p.id <> new.id) then
    raise exception 'HG_BAD_PARTNER: the partner must be entered in the same class' using errcode = '22023';
  end if;
  return new;
end $function$;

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

-- StatBook results home, live board and event day: Phase 3 Track C, W19 (live leaderboard), W34 and W35 (event
-- day board and arena status), W36 (rounds and pay) and W50 (results home: My Results timeline first, Live now row,
-- pinned and reorderable boards and associations, filters). From the Section 13 audit (RP-066 Sofascore trending:
-- Live now ranked by how many members are watching; RS-36, RS-37, RS-49). Kinnon, Dec 19: every missing piece is
-- Day 1. Numbers are Admin settings; the switches results_live, results_trending, results_pins, results_event_day,
-- results_arena_status, results_near_me, results_projected_pay and results_time_needed already exist (20261219073000).
-- Additive: one new column, nine new settings and new functions only. Undo: undo/UNDO_20261219073500_horsegpt_statbook_home_live.sql.
-- Touches only horsegpt.

-- 1. Settings (Admin Studio, logged; bounds checked by system_settings_check).
insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('results_pins_max', '12'::jsonb, false, false, 'Boards and associations a member can pin on Results home.', 'integer', 1, 50, false, 'Pins per member', 'Results', 'pins'),
  ('results_live_window_hours', '12'::jsonb, false, false, 'An event counts as live while results were posted within this many hours.', 'integer', 1, 72, false, 'Live window', 'Results', 'hours'),
  ('results_live_rows', '20'::jsonb, false, false, 'Events in the Live now row.', 'integer', 5, 100, false, 'Live now events', 'Results', 'events'),
  ('results_live_refresh_seconds', '30'::jsonb, false, false, 'Seconds between live board refreshes.', 'integer', 10, 300, false, 'Live board refresh', 'Results', 'seconds'),
  ('results_live_board_rows', '500'::jsonb, false, false, 'Placings read for one live board.', 'integer', 50, 5000, false, 'Live board rows', 'Results', 'rows'),
  ('results_timeline_rows', '50'::jsonb, false, false, 'Lines on the My Results timeline.', 'integer', 10, 500, false, 'Timeline lines', 'Results', 'lines'),
  ('results_top_money_rows', '10'::jsonb, false, false, 'Riders in Top money here on a live board.', 'integer', 3, 100, false, 'Top money rows', 'Results', 'riders'),
  ('results_event_updates_rows', '10'::jsonb, false, false, 'Producer updates shown on the event day board and arena status.', 'integer', 1, 100, false, 'Event updates shown', 'Results', 'updates'),
  ('results_program_next', '3'::jsonb, false, false, 'Classes shown after On deck for each arena.', 'integer', 1, 20, false, 'Next classes shown', 'Results', 'classes')
on conflict (key) do nothing;

-- 2. Pins (RS-49): a pin is a follow with a place in the member's order. Empty = not pinned.
alter table horsegpt.result_follows add column pin_order smallint check (pin_order is null or pin_order between 1 and 999);

-- Pin, move or unpin one of the member's own follows of a board or association (p_order null unpins). The order is
-- squeezed back to 1..n after each change so moving up and down always works.
create function horsegpt.pin_result_follow(p_kind text, p_ref text, p_order int) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_max jsonb; v_have int; v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to pin' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_pins') then raise exception 'HG_OFF: pins are paused' using errcode = '22023'; end if;
  if p_kind not in ('board', 'association') then raise exception 'HG_BAD_VALUE: only boards and associations pin' using errcode = '22023'; end if;
  select id into v_id from horsegpt.result_follows
   where member_id = (select auth.uid()) and target_kind = p_kind and target_ref = p_ref for update;
  if v_id is null then raise exception 'HG_NOT_FOUND: follow it first' using errcode = '22023'; end if;
  if p_order is not null then
    select s.value into v_max from horsegpt.system_settings s where s.key = 'results_pins_max';
    select count(*) into v_have from horsegpt.result_follows
     where member_id = (select auth.uid()) and pin_order is not null and id <> v_id;
    if v_max is not null and v_have >= (v_max #>> '{}')::int then
      raise exception 'HG_LIMIT: you have pinned the most this allows' using errcode = '22023';
    end if;
    -- Make room: everything at or after the new place moves down one.
    update horsegpt.result_follows set pin_order = pin_order + 1
     where member_id = (select auth.uid()) and pin_order >= greatest(p_order, 1) and id <> v_id;
  end if;
  update horsegpt.result_follows set pin_order = case when p_order is null then null else greatest(p_order, 1) end where id = v_id;
  with o as (
    select id, row_number() over (order by pin_order, created_at) as n from horsegpt.result_follows
     where member_id = (select auth.uid()) and pin_order is not null)
  update horsegpt.result_follows f set pin_order = o.n from o where f.id = o.id and f.pin_order is distinct from o.n;
end $$;
alter function horsegpt.pin_result_follow(text, text, int) owner to postgres;
revoke all on function horsegpt.pin_result_follow(text, text, int) from public, anon;
grant execute on function horsegpt.pin_result_follow(text, text, int) to authenticated, service_role;

-- How many members follow one target: a number only, so the live row can rank events by follows the caller can't
-- read one by one. Owner-only follows count too; no follower is ever named.
create function horsegpt.result_follows_count(p_kind text, p_ref text) returns int
  language sql stable security definer set search_path = '' as $$
  select count(*)::int from horsegpt.result_follows f where f.target_kind = p_kind and f.target_ref = p_ref;
$$;
alter function horsegpt.result_follows_count(text, text) owner to postgres;
revoke all on function horsegpt.result_follows_count(text, text) from public;
grant execute on function horsegpt.result_follows_count(text, text) to anon, authenticated, service_role;

-- 3. Live now (RP-066): events with placings posted inside the live window, ranked by how many members watch them
--    (follows of the event), then by the newest posting. Runs as the caller, so the rows counted are only placings
--    the caller may already read (results_select); watchers are a count, never names.
create function horsegpt.results_live_now(p_limit int)
returns table (event_id uuid, event_name text, city text, starts_on date, slug text, lines bigint, unofficial bigint,
               last_posted timestamptz, watchers bigint)
  language sql stable security invoker set search_path = '' as $$
  with w as (select horsegpt.results_setting_int('results_live_window_hours') as hours),
  posted as (
    select r.event_id, count(*) as lines, count(*) filter (where r.status = 'unofficial') as unofficial,
           max(r.updated_at) as last_posted
      from horsegpt.results r, w
     where r.updated_at > now() - make_interval(hours => w.hours)
       and r.status in ('unofficial', 'official', 'corrected')
     group by r.event_id)
  select e.id, e.name, e.city, e.starts_on,
         (select pg.slug from horsegpt.result_event_pages pg where pg.event_id = e.id and not pg.paused),
         p.lines, p.unofficial, p.last_posted,
         horsegpt.result_follows_count('event', e.id::text)::bigint
    from posted p join horsegpt.events e on e.id = p.event_id
   where horsegpt.results_switch_on('results_live') and e.hidden_at is null
   order by 9 desc, p.last_posted desc
   limit least(greatest(coalesce(p_limit, 20), 1), 100);
$$;

alter function horsegpt.results_live_now(int) owner to postgres;
revoke all on function horsegpt.results_live_now(int) from public;
grant execute on function horsegpt.results_live_now(int) to authenticated, service_role;

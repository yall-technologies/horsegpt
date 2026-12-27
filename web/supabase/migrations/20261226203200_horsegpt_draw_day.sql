-- The draw and the day of the show: a draw that can be proven fair, moves that are written down, friends drawn together, ride times,
-- back numbers, scratch reasons, several judges, on-deck notices and the announcer's list.
-- Additive. Undo: supabase/undo/UNDO_20261226203200_horsegpt_draw_day.sql

alter table horsegpt.classes add column if not exists draw_gap integer check (draw_gap between 1 and 50);
alter table horsegpt.classes add column if not exists pace_seconds integer check (pace_seconds between 5 and 3600);
alter table horsegpt.classes add column if not exists drag_every integer check (drag_every between 1 and 500);
alter table horsegpt.classes add column if not exists drag_minutes integer check (drag_minutes between 1 and 120);
alter table horsegpt.classes add column if not exists score_rule text not null default 'sum' check (score_rule in ('sum', 'average', 'drop_high_low'));
alter table horsegpt.classes add column if not exists judges integer not null default 1 check (judges between 1 and 9);
grant select (draw_gap, pace_seconds, drag_every, drag_minutes, score_rule, judges) on horsegpt.classes to authenticated;
grant insert (score_rule, judges), update (score_rule, judges) on horsegpt.classes to authenticated;
alter table horsegpt.entries add column if not exists buddy_group uuid;
alter table horsegpt.entries add column if not exists scratch_reason text check (char_length(scratch_reason) <= 200);
grant select (buddy_group, scratch_reason) on horsegpt.entries to authenticated;
comment on column horsegpt.entries.buddy_group is 'Entries drawn next to each other because the riders asked for it.';

create table if not exists horsegpt.class_draws (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references horsegpt.classes (id) on delete cascade,
  version integer not null check (version >= 1),
  kind text not null check (kind in ('random', 'slowest_first', 'move', 'late_entry')),
  seed text,
  detail text check (char_length(detail) <= 300),
  drawn uuid[] not null default '{}',
  made_by uuid references auth.users (id) on delete set null,
  made_at timestamptz not null default now(),
  unique (class_id, version)
);
comment on table horsegpt.class_draws is 'Every draw and every change to one, with the seed, so a draw can be shown to be fair.';

create table if not exists horsegpt.run_scores (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references horsegpt.entries (id) on delete cascade,
  judge_no integer not null check (judge_no between 1 and 9),
  score numeric not null check (score between 0 and 1000),
  saved_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (entry_id, judge_no)
);
comment on table horsegpt.run_scores is 'Each judges score for a run. The class rule turns them into one score.';

alter table horsegpt.class_draws enable row level security;
alter table horsegpt.class_draws force row level security;
alter table horsegpt.run_scores enable row level security;
alter table horsegpt.run_scores force row level security;
create policy class_draws_read on horsegpt.class_draws for select to authenticated
  using ((select auth.uid()) is not null and exists (select 1 from horsegpt.classes c where c.id = class_id and horsegpt.can_staff_event(c.event_id))); -- the notes name riders, so the office only
create policy run_scores_read on horsegpt.run_scores for select to authenticated
  using ((select auth.uid()) is not null and (exists (select 1 from horsegpt.results r where r.entry_id = run_scores.entry_id and r.status in ('unofficial', 'official', 'corrected'))
    or exists (select 1 from horsegpt.entries n where n.id = run_scores.entry_id and horsegpt.can_run_event(n.event_id)))); -- the office sees scores before every judge is in
revoke all on horsegpt.class_draws, horsegpt.run_scores from public, anon, authenticated;
grant select on horsegpt.class_draws, horsegpt.run_scores to authenticated;
grant select, insert, update, delete on horsegpt.class_draws, horsegpt.run_scores to service_role;

-- Ride times and drags for a drawn class, from its own pace. p_from starts the runs still to come at that moment.
create or replace function horsegpt.class_ride_times(p_class uuid, p_from timestamptz default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_n int; v_first int;
begin
  select * into c from horsegpt.classes where id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  select min(n.draw_position) into v_first from horsegpt.entries n where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled')
     and not exists (select 1 from horsegpt.results r where r.entry_id = n.id and r.status in ('unofficial', 'official', 'corrected'));
  with t as (
    select n.id, coalesce(c.drag_every > 0 and n.draw_position > 1 and (n.draw_position - 1) % c.drag_every = 0, false) drag,
           case when c.pace_seconds is null or coalesce(p_from, c.starts_at) is null then n.ride_at
                else coalesce(p_from, c.starts_at) + make_interval(secs => (n.draw_position - b.pos) * c.pace_seconds
                       + coalesce(((n.draw_position - 1) / c.drag_every - (b.pos - 1) / c.drag_every) * coalesce(c.drag_minutes, 0) * 60, 0)) end at
      from horsegpt.entries n cross join (select case when p_from is null then 1 else coalesce(v_first, 1) end pos) b
     where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled') and n.draw_position >= b.pos)
  update horsegpt.entries n set drag_before = t.drag, ride_at = t.at from t where t.id = n.id and (n.drag_before is distinct from t.drag or n.ride_at is distinct from t.at);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.class_draw_log(p_class uuid, p_kind text, p_seed text, p_detail text)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.class_draws (class_id, version, kind, seed, detail, drawn, made_by)
  select p_class, coalesce((select max(d.version) from horsegpt.class_draws d where d.class_id = p_class), 0) + 1, p_kind, p_seed, left(p_detail, 300),
         coalesce((select array_agg(n.id order by n.draw_position) from horsegpt.entries n where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled')), '{}'), (select auth.uid());
$$;

-- Draw a class: a seeded shuffle that keeps one rider's horses apart, honors early and late asks where it can, and draws friends together.
-- A short go runs slowest to fastest instead. Every rider named on an entry counts as their own person, walk-ups too.
create or replace function horsegpt.producer_draw_class(p_class uuid, p_min_gap integer default 3, p_seconds_per_run integer default null, p_drag_every integer default null, p_drag_minutes integer default 10)
returns integer language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_ids uuid[]; v_keys text[]; v_prefs text[]; v_pals uuid[]; v_out uuid[] := '{}'; v_recent text[] := '{}'; v_seed text := replace(gen_random_uuid()::text, '-', '');
        v_pick int; v_gap int := greatest(1, coalesce(p_min_gap, 1)); v_total int; v_left int; v_pal uuid;
begin
  select * into c from horsegpt.classes where id = p_class for update;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.results r where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected')) then
    raise exception 'HG_ALREADY_RUNNING: runs are saved in this class. Move riders one at a time instead' using errcode = '22023';
  end if;
  update horsegpt.classes k set draw_gap = v_gap, pace_seconds = p_seconds_per_run, drag_every = nullif(p_drag_every, 0), drag_minutes = nullif(p_drag_minutes, 0) where k.id = p_class;
  if c.rides_as = 'short_go' then
    select coalesce(array_agg(n.id order by f.t desc nulls first, f.s nulls first, md5(v_seed || n.id::text)), '{}') into v_out from horsegpt.entries n
      left join lateral (select r.time_seconds t, r.score s from horsegpt.results r where r.class_id = c.rides_on and r.status in ('unofficial', 'official', 'corrected') and r.no_time_code is null
        and horsegpt.entry_rider_key(r.rider_profile_id, r.rider_name, null) = horsegpt.entry_rider_key(n.rider_profile_id, coalesce(n.rider_name, (select p.name from horsegpt.profiles p where p.id = n.rider_profile_id)), null)
        and horsegpt.entry_horse_key(r.animal_id, r.registry_horse_id, r.horse_name) = horsegpt.entry_horse_key(n.animal_id, n.registry_horse_id, coalesce(n.horse_name, (select a.name from horsegpt.animals a where a.id = n.animal_id))) limit 1) f on true
     where n.class_id = p_class and n.status not in ('scratched', 'cancelled');
  else
    select coalesce(array_agg(x.id order by x.r), '{}'), coalesce(array_agg(x.k order by x.r), '{}'), coalesce(array_agg(x.start_pref order by x.r), '{}'), coalesce(array_agg(x.buddy_group order by x.r), '{}')
      into v_ids, v_keys, v_prefs, v_pals
      from (select n.id, horsegpt.entry_rider_key(n.rider_profile_id, n.rider_name, n.entrant_id) k, n.start_pref, n.buddy_group, md5(v_seed || n.id::text) r
              from horsegpt.entries n where n.class_id = p_class and n.status not in ('scratched', 'cancelled')) x;
    v_total := coalesce(array_length(v_ids, 1), 0);
    v_left := v_total;
    while v_left > 0 loop
      select s.i into v_pick from (
        select i, k, pref, pal, count(*) over (partition by k) mine, array_position(v_recent, k) seen from unnest(v_keys, v_prefs, v_pals) with ordinality t(k, pref, pal, i)) s
        cross join lateral (select max(m.n) most, count(*) filter (where m.n = (select max(z.n) from (select count(*) n from unnest(v_keys) y group by y) z)) ties from (select count(*) n from unnest(v_keys) y group by y) m) h
       order by (s.seen is not null), case when s.seen is not null then s.seen else 0 end,
                (s.mine = h.most and h.most > 1 and (h.most - 1) * v_gap + h.ties >= v_left) desc,
                (coalesce(s.pal = v_pal, false)) desc,
                case s.pref when 'early' then 0 when 'middle' then case when (v_total - v_left) * 3 between v_total and v_total * 2 then 0 else 2 end when 'late' then case when (v_total - v_left) * 3 >= v_total * 2 then 0 else 3 end else 1 end,
                s.i
       limit 1;
      v_out := v_out || v_ids[v_pick];
      v_pal := v_pals[v_pick];
      v_recent := v_recent || v_keys[v_pick];
      if v_gap = 1 then v_recent := '{}'; elsif array_length(v_recent, 1) > v_gap - 1 then v_recent := v_recent[2:]; end if;
      v_ids := v_ids[1 : v_pick - 1] || v_ids[v_pick + 1 :]; v_keys := v_keys[1 : v_pick - 1] || v_keys[v_pick + 1 :];
      v_prefs := v_prefs[1 : v_pick - 1] || v_prefs[v_pick + 1 :]; v_pals := v_pals[1 : v_pick - 1] || v_pals[v_pick + 1 :];
      v_left := v_left - 1;
    end loop;
  end if;
  update horsegpt.entries n set draw_position = o.pos from unnest(v_out) with ordinality as o(eid, pos) where n.id = o.eid;
  perform horsegpt.class_ride_times(p_class);
  update horsegpt.classes set status = 'drawn' where id = p_class and status in ('open', 'closed');
  perform horsegpt.class_draw_log(p_class, case when c.rides_as = 'short_go' then 'slowest_first' else 'random' end, v_seed, 'At least ' || (v_gap - 1) || ' riders between one rider''s horses where there is room');
  return coalesce(array_length(v_out, 1), 0);
end $$;

-- Move one rider in the draw, or slot in a late entry. The change is written down.
create or replace function horsegpt.draw_move(p_entry uuid, p_to integer, p_why text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare n horsegpt.entries%rowtype; v_max int; v_to int; v_from int;
begin
  select * into n from horsegpt.entries where id = p_entry;
  if not found or not horsegpt.can_run_event(n.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if n.status in ('scratched', 'cancelled') then raise exception 'HG_SCRATCHED: that entry is out' using errcode = '22023'; end if;
  perform 1 from horsegpt.classes c where c.id = n.class_id for update;
  select n2.draw_position into v_from from horsegpt.entries n2 where n2.id = p_entry;
  select coalesce(max(x.draw_position), 0) into v_max from horsegpt.entries x where x.class_id = n.class_id and x.id <> p_entry and x.status not in ('scratched', 'cancelled');
  v_to := greatest(1, least(coalesce(p_to, v_max + 1), v_max + 1));
  if v_from is not null then v_to := least(v_to, greatest(v_max, v_from)); end if;
  -- only the riders between the old and the new place shift by one; everyone else keeps their number
  update horsegpt.entries x set draw_position = x.draw_position + case when v_from is null or v_to < v_from then 1 else -1 end
   where x.class_id = n.class_id and x.id <> p_entry and x.status not in ('scratched', 'cancelled')
     and case when v_from is null then x.draw_position >= v_to when v_to < v_from then x.draw_position >= v_to and x.draw_position < v_from else x.draw_position > v_from and x.draw_position <= v_to end;
  update horsegpt.entries x set draw_position = v_to where x.id = p_entry;
  perform horsegpt.class_ride_times(n.class_id);
  update horsegpt.classes set status = 'drawn' where id = n.class_id and status in ('open', 'closed');
  perform horsegpt.class_draw_log(n.class_id, case when v_from is null then 'late_entry' else 'move' end, null, coalesce(n.rider_name, 'A rider') || case when v_from is null then ' added at ' || v_to else ' moved from ' || v_from || ' to ' || v_to end || coalesce(': ' || nullif(btrim(p_why), ''), ''));
  return v_to;
end $$;

-- Draw these entries next to each other. An empty list of friends lets one go.
create or replace function horsegpt.draw_together(p_entries uuid[], p_on boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_event uuid; v_n int; v_group uuid := gen_random_uuid();
begin
  select min(n.event_id::text)::uuid into v_event from horsegpt.entries n where n.id = any (p_entries);
  if v_event is null or not horsegpt.can_run_event(v_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_on and coalesce(array_length(p_entries, 1), 0) not between 2 and horsegpt.setting_int('producer_buddy_max') then
    raise exception 'HG_BUDDIES: pick 2 to % entries', horsegpt.setting_int('producer_buddy_max') using errcode = '22023';
  end if;
  if (select count(distinct n.class_id) from horsegpt.entries n where n.id = any (p_entries)) > 1 then raise exception 'HG_ONE_CLASS: pick entries of one class' using errcode = '22023'; end if;
  update horsegpt.entries n set buddy_group = case when p_on then v_group end where n.id = any (p_entries) and n.event_id = v_event;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Tell everyone in a class that the draw is up. In the app only; each person's own notice settings apply.
create or replace function horsegpt.draw_tell(p_class uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare c record; r record; v_n int := 0;
begin
  select k.*, e.name event_name, e.slug into c from horsegpt.classes k join horsegpt.events e on e.id = k.event_id where k.id = p_class;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if not horsegpt.flag_on('producer_draw_notices') then raise exception 'HG_OFF' using errcode = '22023'; end if;
  perform 1 from horsegpt.classes k where k.id = p_class for update;
  if exists (select 1 from horsegpt.event_updates u where u.class_id = p_class and u.kind = 'message' and u.message like 'The draw is up for %' and u.created_at >= (select max(d.made_at) from horsegpt.class_draws d where d.class_id = p_class)) then
    raise exception 'HG_TOLD: the riders already know about this draw' using errcode = '22023';
  end if;
  for r in
    select u.user_id, string_agg('#' || n.draw_position || coalesce(' ' || n.horse_name, ''), ', ' order by n.draw_position) spots
      from horsegpt.entries n cross join lateral (select n.entrant_id user_id union select p.owner_id from horsegpt.profiles p where p.id = n.rider_profile_id) u
     where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled') and u.user_id is not null and not (u.user_id = n.entrant_id and horsegpt.can_run_event_as(c.event_id, u.user_id)) group by u.user_id
  loop
    if horsegpt.notify(r.user_id, 'events', 'draw_posted', 'The draw is up: ' || c.name, r.spots || ' · ' || c.event_name, '/events/' || c.slug, null, 'class', p_class) is not null then v_n := v_n + 1; end if;
  end loop;
  insert into horsegpt.event_updates (event_id, class_id, kind, message, created_by) values (c.event_id, p_class, 'message', left('The draw is up for ' || c.name || '.', 300), (select auth.uid()));
  return v_n;
end $$;
create or replace function horsegpt.can_run_event_as(p_event uuid, p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.events e where e.id = p_event and e.owner_id = p_user) or exists (select 1 from horsegpt.event_staff s where s.event_id = p_event and s.user_id = p_user);
$$;

-- Give back numbers to everyone without one: one per rider or one per horse, across the whole event. Numbers already given stay.
create or replace function horsegpt.back_numbers_give(p_event uuid, p_by text default 'rider', p_start integer default 1)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if not horsegpt.can_run_event(p_event) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_by not in ('rider', 'horse') then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  perform 1 from horsegpt.events e where e.id = p_event for update;
  with x as (
    select n.id, n.back_number, n.created_at, case p_by when 'rider' then horsegpt.entry_rider_key(n.rider_profile_id, n.rider_name, n.entrant_id) else horsegpt.entry_horse_key(n.animal_id, n.registry_horse_id, n.horse_name) end k
      from horsegpt.entries n where n.event_id = p_event and n.status not in ('scratched', 'cancelled')),
  have as (select x.k, min(x.back_number) num from x where x.back_number is not null group by x.k),
  want as (select x.k, row_number() over (order by min(x.created_at), x.k) o from x where not exists (select 1 from have h where h.k = x.k) group by x.k),
  free as (select g::text num, row_number() over (order by g) o from generate_series(greatest(1, p_start), greatest(1, p_start) + (select count(*) from x)::int * 2) g where not exists (select 1 from horsegpt.entries n where n.event_id = p_event and n.back_number = g::text)),
  give as (select k, num from have union all select w.k, f.num from want w join free f on f.o = w.o)
  update horsegpt.entries n set back_number = g.num from x join give g on g.k = x.k where n.id = x.id and n.back_number is null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function horsegpt.entry_scratch(p_entry uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_event uuid;
begin
  select n.event_id into v_event from horsegpt.entries n where n.id = p_entry;
  if v_event is null or not horsegpt.can_staff_event(v_event) then raise exception 'HG_NOT_ALLOWED: event staff only' using errcode = '42501'; end if;
  update horsegpt.entries n set status = 'scratched', scratch_reason = nullif(left(btrim(p_reason), 200), '') where n.id = p_entry and n.status not in ('scratched', 'cancelled');
end $$;

-- Save a run. The same steps as before, for the class the entry is in, with its round, and a heads-up to the rider who is close.
create or replace function horsegpt.office_save_run(p_entry uuid, p_time_seconds numeric, p_time_text text default null, p_no_time_code text default null, p_score numeric default null, p_points numeric default null, p_client_uuid uuid default null, p_device text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare en horsegpt.entries%rowtype; ev horsegpt.events%rowtype; c horsegpt.classes%rowtype; v_id uuid; v_scorer boolean; v_prev horsegpt.results%rowtype; v_next record;
begin
  select * into en from horsegpt.entries where id = p_entry;
  if not found then raise exception 'HG_ENTRY_GONE: this entry was removed; refresh the draw' using errcode = 'P0002'; end if;
  if not horsegpt.can_run_event(en.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if p_client_uuid is not null then
    select r.id into v_id from horsegpt.results r where r.client_uuid = p_client_uuid;
    if v_id is not null then return v_id; end if;
  end if;
  if en.status in ('scratched', 'cancelled') then raise exception 'HG_SCRATCHED: that entry is out. Put it back in first' using errcode = '22023'; end if;
  select * into c from horsegpt.classes where id = en.class_id;
  if c.rides_as in ('average', 'sidepot', 'carryover') then raise exception 'HG_RIDES: this class takes its runs from another one. Score that one' using errcode = '22023'; end if;
  select * into ev from horsegpt.events where id = en.event_id;
  v_scorer := horsegpt.is_event_scorer(en.event_id);
  select * into v_prev from horsegpt.results r where r.entry_id = p_entry and r.class_id = en.class_id and r.status in ('unofficial', 'official', 'corrected')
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
    perform horsegpt.class_flag_rework(en.class_id);
    return v_prev.id;
  end if;
  insert into horsegpt.results (event_id, class_id, entry_id, data_source_id, back_number, run_order, horse_name, animal_id,
    registry_horse_id, rider_name, rider_profile_id, time_seconds, time_text, no_time_code, score, points, status, recorded_by,
    recorded_device, recorded_by_scorer, client_uuid, go_round)
  values (en.event_id, en.class_id, en.id, ev.data_source_id, en.back_number, en.draw_position,
    coalesce(en.horse_name, (select a.name from horsegpt.animals a where a.id = en.animal_id)), en.animal_id, en.registry_horse_id,
    coalesce(en.rider_name, (select p.name from horsegpt.profiles p where p.id = en.rider_profile_id)), en.rider_profile_id,
    p_time_seconds, coalesce(p_time_text, p_time_seconds::text), p_no_time_code, p_score, p_points, 'unofficial',
    (select auth.uid()), left(p_device, 80), v_scorer, p_client_uuid, c.round_no)
  returning id into v_id;
  perform horsegpt.class_flag_rework(en.class_id);
  update horsegpt.classes set status = 'running' where id = en.class_id and status in ('open', 'closed', 'drawn');
  update horsegpt.events set status = 'live' where id = en.event_id and status = 'published';
  if horsegpt.flag_on('producer_on_deck_notices') then
    for v_next in select w.* from (
        select n.id, n.entrant_id, n.rider_profile_id, n.horse_name, row_number() over (order by n.draw_position) k from horsegpt.entries n
         where n.class_id = en.class_id and n.draw_position is not null and n.status not in ('scratched', 'cancelled')
           and not exists (select 1 from horsegpt.results x where x.entry_id = n.id and x.class_id = en.class_id and x.status in ('unofficial', 'official', 'corrected'))) w
       where w.k = horsegpt.setting_int('producer_on_deck') and not exists (select 1 from horsegpt.notifications z where z.kind = 'on_deck' and z.ref_id = w.id) loop
      perform horsegpt.notify(u.uid, 'events', 'on_deck', 'Get ready: you are number ' || v_next.k || ' in line', coalesce(v_next.horse_name || ' · ', '') || c.name, '/events/' || ev.slug, null, 'entry', v_next.id)
         from (select v_next.entrant_id uid union select p.owner_id from horsegpt.profiles p where p.id = v_next.rider_profile_id) u where u.uid is not null and not horsegpt.can_run_event_as(en.event_id, u.uid);
    end loop;
  end if;
  return v_id;
end $$;

-- One judge's score. When every judge is in, the class rule makes the run's score: added up, averaged, or added without the highest and lowest.
create or replace function horsegpt.judge_score_save(p_entry uuid, p_judge integer, p_score numeric)
returns numeric language plpgsql security definer set search_path = '' as $$
declare c horsegpt.classes%rowtype; v_total numeric; v_n int;
begin
  select k.* into c from horsegpt.classes k join horsegpt.entries n on n.class_id = k.id where n.id = p_entry;
  if not found or not horsegpt.can_run_event(c.event_id) then raise exception 'HG_NOT_ALLOWED: show office only' using errcode = '42501'; end if;
  if exists (select 1 from horsegpt.entries n where n.id = p_entry and n.status in ('scratched', 'cancelled')) then raise exception 'HG_SCRATCHED: that entry is out. Put it back in first' using errcode = '22023'; end if;
  if p_judge not between 1 and c.judges or p_score is null then raise exception 'HG_BAD_VALUE' using errcode = '22023'; end if;
  insert into horsegpt.run_scores (entry_id, judge_no, score, saved_by) values (p_entry, p_judge, p_score, (select auth.uid()))
  on conflict (entry_id, judge_no) do update set score = excluded.score, saved_by = excluded.saved_by, updated_at = now();
  select count(*), case c.score_rule when 'average' then round(avg(s.score), 3) when 'drop_high_low' then sum(s.score) - case when count(*) >= 3 then max(s.score) + min(s.score) else 0 end else sum(s.score) end
    into v_n, v_total from horsegpt.run_scores s where s.entry_id = p_entry and s.judge_no <= c.judges;
  if v_n < c.judges then return null; end if;
  perform horsegpt.office_save_run(p_entry, null, null, null, v_total, null, null, 'judges');
  return v_total;
end $$;

-- What the announcer reads: who is up, on deck and next, with the horse's best run, last results and who sponsors the class.
create or replace function horsegpt.announcer_list(p_class uuid)
returns table (entry_id uuid, draw_position integer, back_number text, rider_name text, rider_from text, horse_name text, sire text, dam text, best_seconds numeric, best_at text, starts integer, last_line text, drag_before boolean, notes text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_event uuid;
begin
  select c.event_id into v_event from horsegpt.classes c where c.id = p_class;
  if v_event is null or not horsegpt.can_staff_event(v_event) then raise exception 'HG_NOT_ALLOWED: event staff only' using errcode = '42501'; end if;
  return query
    select n.id, n.draw_position, n.back_number, coalesce(n.rider_name, p.name), case when not p.is_minor and horsegpt.can_view_profile(p.id) then nullif(concat_ws(', ', case when p.owner_id is null or horsegpt.field_visible(p.owner_id, 'city') then p.city end, case when p.owner_id is null or horsegpt.field_visible(p.owner_id, 'residence_state') then p.state end), '') end, coalesce(n.horse_name, a.name), a.sire, a.dam, b.t, b.at, coalesce(b.starts, 0), l.line, n.drag_before, n.notes
      from horsegpt.entries n
      left join horsegpt.profiles p on p.id = n.rider_profile_id
      left join horsegpt.animals a on a.id = n.animal_id and horsegpt.can_view_animal(n.animal_id)
      left join lateral (select min(r.time_seconds) t, (array_agg(e.name order by r.time_seconds))[1] at, count(*)::int starts from horsegpt.results r join horsegpt.events e on e.id = r.event_id
         where r.animal_id = n.animal_id and r.status in ('official', 'corrected') and r.time_seconds is not null and r.no_time_code is null) b on true
      left join lateral (select concat_ws(' · ', e.name, r.division, 'place ' || r.place, r.time_text) line from horsegpt.results r join horsegpt.events e on e.id = r.event_id
         where r.animal_id = n.animal_id and r.status in ('official', 'corrected') and r.place is not null order by e.starts_on desc limit 1) l on true
     where n.class_id = p_class and n.draw_position is not null and n.status not in ('scratched', 'cancelled')
       and not exists (select 1 from horsegpt.results r where r.entry_id = n.id and r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected'))
     order by n.draw_position limit horsegpt.setting_int('producer_announcer_runs');
end $$;

-- The big screen: what live_class_board does not carry. Who may look is decided by live_class_board itself, which refuses first.
create or replace function horsegpt.board_extras(p_class uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_best numeric;
begin
  perform 1 from horsegpt.live_class_board(p_class) b limit 1;
  select min(r.time_seconds) into v_best from horsegpt.results r
   where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.no_time_code is null;
  return jsonb_build_object(
    'cutoffs', coalesce((select jsonb_agg(jsonb_build_object('division', k.division, 'starts_at_seconds', k.starts_at_seconds) order by k.sort) from horsegpt.class_cutoffs(p_class, v_best) k), '[]'),
    'scores', coalesce((select jsonb_agg(jsonb_build_array(r.run_order, r.score)) from horsegpt.results r
       where r.class_id = p_class and r.status in ('unofficial', 'official', 'corrected') and r.score is not null and r.run_order is not null), '[]'));
end $$;

revoke all on function horsegpt.class_ride_times(uuid, timestamptz), horsegpt.class_draw_log(uuid, text, text, text), horsegpt.draw_move(uuid, integer, text), horsegpt.draw_together(uuid[], boolean), horsegpt.draw_tell(uuid), horsegpt.can_run_event_as(uuid, uuid),
  horsegpt.back_numbers_give(uuid, text, integer), horsegpt.entry_scratch(uuid, text), horsegpt.judge_score_save(uuid, integer, numeric), horsegpt.announcer_list(uuid), horsegpt.board_extras(uuid) from public, anon, authenticated;
grant execute on function horsegpt.class_ride_times(uuid, timestamptz), horsegpt.draw_move(uuid, integer, text), horsegpt.draw_together(uuid[], boolean), horsegpt.draw_tell(uuid),
  horsegpt.back_numbers_give(uuid, text, integer), horsegpt.entry_scratch(uuid, text), horsegpt.judge_score_save(uuid, integer, numeric), horsegpt.announcer_list(uuid), horsegpt.board_extras(uuid) to authenticated;

insert into core.node_sources (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description) values
  ('class_draws', 'id', '{id}', 'event_show', 'class_draw', null, null, 'made_by', 'belongs_to', true, true, 'One draw of a class, made a node when first looked up'),
  ('run_scores', 'id', '{id}', 'entry_run_result', 'run_score', null, null, 'saved_by', 'belongs_to', true, true, 'One judges score, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger class_draws_node after delete on horsegpt.class_draws for each row execute function core.sync_node_trigger();
create trigger run_scores_node after delete on horsegpt.run_scores for each row execute function core.sync_node_trigger();

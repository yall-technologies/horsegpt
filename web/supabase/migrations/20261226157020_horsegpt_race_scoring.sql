-- Race picks: points are worked out once in the database when a race is official, again after a correction, and every leaderboard reads the same rows.
-- Results typed by a member can be confirmed by others. A show's own results score its races by themselves.
-- Undo: web/supabase/undo/UNDO_20261226157020_horsegpt_race_scoring.sql
create table horsegpt.race_scores (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references horsegpt.race_cards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  race_date date not null,
  points integer not null default 0 check (points >= 0),
  win_pick boolean not null default false,
  win_hit boolean not null default false,
  place_hit boolean not null default false,
  show_hit boolean not null default false,
  exacta_hit boolean not null default false,
  surprise boolean not null default false,
  best boolean not null default false,
  safe boolean,
  held boolean not null default false,
  scored_at timestamptz not null default now(),
  unique (card_id, user_id)
);
create index race_scores_user_idx on horsegpt.race_scores (user_id, race_date);
create index race_scores_day_idx on horsegpt.race_scores (race_date);
create table horsegpt.race_confirms (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references horsegpt.race_cards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  agrees boolean not null,
  created_at timestamptz not null default now(),
  unique (card_id, user_id)
);
create index race_confirms_user_idx on horsegpt.race_confirms (user_id);
create table horsegpt.race_votes (
  id uuid primary key default gen_random_uuid(),
  card_id uuid not null references horsegpt.race_cards (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  race_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, race_date)
);
create index race_votes_card_idx on horsegpt.race_votes (card_id);
alter table horsegpt.race_scores enable row level security;
alter table horsegpt.race_scores force row level security;
alter table horsegpt.race_confirms enable row level security;
alter table horsegpt.race_confirms force row level security;
alter table horsegpt.race_votes enable row level security;
alter table horsegpt.race_votes force row level security;
create policy race_scores_mine on horsegpt.race_scores for select to authenticated
  using (user_id = (select auth.uid()) or horsegpt.race_parent_of(user_id));
create policy race_confirms_mine on horsegpt.race_confirms for select to authenticated using (user_id = (select auth.uid()));
create policy race_votes_mine on horsegpt.race_votes for select to authenticated using (user_id = (select auth.uid()));
revoke all on horsegpt.race_scores, horsegpt.race_confirms, horsegpt.race_votes from public, anon, authenticated;
grant select on horsegpt.race_scores, horsegpt.race_confirms, horsegpt.race_votes to authenticated;
grant all on horsegpt.race_scores, horsegpt.race_confirms, horsegpt.race_votes to service_role;

-- Points of one race for everybody who picked in it. Runs again after a correction: the rows are written over, never added.
create or replace function horsegpt.race_score_card(p_card uuid, p_tell boolean default true)
returns integer language plpgsql security definer set search_path = '' as $$
declare c record; r jsonb; v_total int; v_waiting boolean; s record; v_old int; v_n int := 0;
begin
  select * into c from horsegpt.race_cards rc where rc.id = p_card for update;
  if not found or c.status <> 'official' then
    delete from horsegpt.race_scores where card_id = p_card;
    return 0;
  end if;
  r := horsegpt.race_rules_now() || coalesce(c.rules, '{}'::jsonb);
  select count(*) into v_total from horsegpt.race_picks p join horsegpt.race_entries e on e.id = p.win_entry
   where p.card_id = p_card and not e.scratched;
  v_waiting := c.source = 'typed' and (select count(*) from horsegpt.race_confirms f where f.card_id = p_card and f.agrees) < horsegpt.setting_int('race_confirms_needed', 1);
  delete from horsegpt.race_scores x where x.card_id = p_card
     and not exists (select 1 from horsegpt.race_picks p where p.card_id = p_card and p.user_id = x.user_id);
  for s in
    with fin as (select e.id, e.finish_pos pos, e.scratched from horsegpt.race_entries e where e.card_id = p_card),
    won as (select p.win_entry e, count(*) n from horsegpt.race_picks p where p.card_id = p_card and p.win_entry is not null group by p.win_entry),
    hits as (
      select p.user_id, p.best, coalesce(not w.scratched, false) win_pick,
             coalesce(w.pos = 1, false) win_hit, coalesce(pl.pos <= 2, false) place_hit, coalesce(sh.pos <= 3, false) show_hit,
             coalesce(x1.pos = 1 and (x2.pos = 2 or x2.pos = 1), false) exacta_hit,
             coalesce(w.pos = 1, false) and v_total >= (r ->> 'surprise_least')::int
               and won.n * 100 <= v_total * (r ->> 'surprise_share')::int surprise,
             case when p.best and not coalesce(w.scratched, true) then coalesce(w.pos <= (r ->> 'safe_place')::int, false) end safe
        from horsegpt.race_picks p
        left join fin w on w.id = p.win_entry left join fin pl on pl.id = p.place_entry left join fin sh on sh.id = p.show_entry
        left join fin x1 on x1.id = p.exacta_first left join fin x2 on x2.id = p.exacta_second
        left join won on won.e = p.win_entry
       where p.card_id = p_card)
    select h.*, (case when h.win_hit then (r ->> 'win')::int * case when h.best then (r ->> 'best_times')::int else 1 end else 0 end
             + case when h.place_hit then (r ->> 'place')::int else 0 end + case when h.show_hit then (r ->> 'show')::int else 0 end
             + case when h.exacta_hit then (r ->> 'exacta')::int else 0 end + case when h.surprise then (r ->> 'surprise')::int else 0 end)::int pts
      from hits h
  loop
    select x.points into v_old from horsegpt.race_scores x where x.card_id = p_card and x.user_id = s.user_id;
    insert into horsegpt.race_scores (card_id, user_id, race_date, points, win_pick, win_hit, place_hit, show_hit, exacta_hit, surprise, best, safe, held)
    values (p_card, s.user_id, c.race_date, s.pts, s.win_pick, s.win_hit, s.place_hit, s.show_hit, s.exacta_hit, s.surprise, s.best, s.safe,
            v_waiting and s.user_id is not distinct from c.results_by)
    on conflict (card_id, user_id) do update set race_date = excluded.race_date, points = excluded.points, win_pick = excluded.win_pick, win_hit = excluded.win_hit,
      place_hit = excluded.place_hit, show_hit = excluded.show_hit, exacta_hit = excluded.exacta_hit, surprise = excluded.surprise,
      best = excluded.best, safe = excluded.safe, held = excluded.held, scored_at = now();
    v_n := v_n + 1;
    if p_tell and v_old is distinct from s.pts and s.user_id is distinct from c.results_by then
      perform horsegpt.race_tell(s.user_id, 'race_scored', p_card, s.pts, v_old is not null);
    end if;
  end loop;
  return v_n;
end $$;

-- One in-app notice about a race. A member who hides results is told there are results, never what they are.
create or replace function horsegpt.race_tell(p_user uuid, p_kind text, p_card uuid, p_points integer default null, p_again boolean default false, p_horse text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; pl record; v_name text; v_title text; v_body text; v_id uuid;
begin
  if not horsegpt.race_on() or not horsegpt.flag_on('race_notices') then return; end if;
  select rc.* into c from horsegpt.race_cards rc where rc.id = p_card;
  if not found then return; end if;
  select * into pl from horsegpt.race_players rp where rp.user_id = p_user;
  if not coalesce(case p_kind when 'race_scored' then pl.tell_scored when 'race_scratched' then pl.tell_scratched
                              when 'race_entered' then pl.tell_entered else pl.tell_soon end, true) then return; end if;
  v_name := case when c.source = 'show' then coalesce(c.race_type, c.track) || ' at ' || c.track else c.track || ', race ' || c.race_no end;
  case p_kind
    when 'race_scored' then
      v_title := case when p_again then 'Results corrected: ' else 'Results are in: ' end || v_name;
      v_body := case when coalesce(pl.hide_results, false) then 'Open the race when you are ready to see how it went.'
                     when p_points = 0 then 'No points from this one.' else 'You earned ' || p_points || case when p_points = 1 then ' point.' else ' points.' end end;
    when 'race_scratched' then
      v_title := coalesce(p_horse, 'A horse you picked') || ' is scratched'; v_body := v_name || '. Pick another horse before the race closes.';
    when 'race_entered' then
      v_title := coalesce(p_horse, 'A name you follow') || ' is entered'; v_body := v_name || '. Make your pick for fun and points.';
    else
      v_title := v_name || ' is about to start'; v_body := 'Picks close soon.';
  end case;
  -- In the app only, as the switch says: a member who asked for results by email doesn't get every race by email too.
  v_id := horsegpt.notify(p_user, 'results_alerts', p_kind, v_title, v_body, '/race-picks/' || p_card, null, 'race_card', p_card);
  update horsegpt.notifications n set email_state = 'none' where n.id = v_id and n.email_state = 'pending';
end $$;

-- Results typed by the member who added the race, or by an admin. Two horses may share a place. Saving again is a correction.
create or replace function horsegpt.race_results_save(p_card uuid, p_finish jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; k text; v int; n int := 0;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  select * into c from horsegpt.race_cards rc where rc.id = p_card for update;
  if not found or not horsegpt.is_member() or not (c.created_by is not distinct from (select auth.uid()) or horsegpt.is_admin()) then
    raise exception 'HG_NOT_YOURS: only the member who added this race can enter results' using errcode = '42501';
  end if;
  if c.source = 'show' then raise exception 'HG_SHOW_RACE: the show''s own results score this one' using errcode = '42501'; end if;
  -- With no post time, results wait until that day has begun where the race is: the time zone it was typed in.
  if c.starts_at > now() or (c.starts_at is null and c.race_date > horsegpt.race_today(c.tz)) then raise exception 'HG_NOT_RUN: this race has not run yet' using errcode = '22023'; end if;
  update horsegpt.race_entries set finish_pos = null where card_id = p_card and finish_pos is not null;
  for k, v in select key, (value #>> '{}')::int from jsonb_each(coalesce(p_finish, '{}'::jsonb)) loop
    update horsegpt.race_entries set finish_pos = v where id = k::uuid and card_id = p_card and not scratched;
    if found then n := n + 1; end if;
  end loop;
  if n = 0 or not exists (select 1 from horsegpt.race_entries e where e.card_id = p_card and e.finish_pos = 1) then
    raise exception 'HG_NO_FINISH: enter at least the winner' using errcode = '22023';
  end if;
  delete from horsegpt.race_confirms where card_id = p_card;
  update horsegpt.race_cards set status = 'official', results_at = now(), results_by = (select auth.uid()) where id = p_card;
  perform horsegpt.race_score_card(p_card);
end $$;
-- The name the app calls. It runs with the member's own rights, as it always has.
create or replace function horsegpt.race_card_results(p_card uuid, p_finish jsonb)
returns void language plpgsql set search_path = '' as $$
begin
  perform horsegpt.race_results_save(p_card, p_finish);
end $$;

create or replace function horsegpt.race_confirm(p_card uuid, p_agrees boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare c record;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  select * into c from horsegpt.race_cards rc where rc.id = p_card for update;
  if not found or not horsegpt.is_member() or c.status <> 'official' or c.source <> 'typed' then
    raise exception 'HG_NOTHING_TO_CONFIRM: this race has no typed results' using errcode = '22023';
  end if;
  if c.results_by = (select auth.uid()) or c.created_by = (select auth.uid()) then
    raise exception 'HG_OWN_RESULTS: another member has to confirm these' using errcode = '42501';
  end if;
  insert into horsegpt.race_confirms (card_id, user_id, agrees) values (p_card, (select auth.uid()), p_agrees)
  on conflict (card_id, user_id) do update set agrees = excluded.agrees, created_at = now();
  perform horsegpt.race_score_card(p_card, false);
end $$;
create or replace function horsegpt.race_confirm_counts(p_card uuid)
returns table (agree integer, disagree integer, needed integer, mine boolean) language sql stable security definer set search_path = '' as $$
  select count(*) filter (where f.agrees)::int, count(*) filter (where not f.agrees)::int, horsegpt.setting_int('race_confirms_needed', 1),
         bool_or(f.agrees) filter (where f.user_id = (select auth.uid()))
    from horsegpt.race_confirms f where f.card_id = p_card and horsegpt.is_member() and horsegpt.race_on();
$$;

-- Bring a show's race up to date from its entries and results. Safe to run any number of times.
create or replace function horsegpt.race_show_sync(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare c record; cl record; e record; v_n int; v_any boolean; v_final boolean; v_before text; v_after text;
begin
  select * into c from horsegpt.race_cards rc where rc.id = p_card and rc.source = 'show' for update;
  if not found then return; end if;
  select k.*, ev.status ev_status, ev.starts_on, ev.timezone into cl from horsegpt.classes k join horsegpt.events ev on ev.id = k.event_id where k.id = c.class_id;
  select coalesce(max(regexp_replace(program_no, '[A-Z]', '')::int + case when program_no ~ '[A-Z]' then 99 * (ascii(right(program_no, 1)) - 64) else 0 end), 0)
    into v_n from horsegpt.race_entries where card_id = p_card;
  for e in
    select en.id, en.horse_name, en.rider_name, en.animal_id, en.status in ('scratched', 'cancelled') gone, re.id line, re.scratched was
      from horsegpt.entries en left join horsegpt.race_entries re on re.card_id = p_card and re.show_entry_id = en.id
     where en.class_id = c.class_id and btrim(coalesce(en.horse_name, '')) <> '' order by en.draw_position nulls last, en.created_at, en.id
  loop
    if e.line is null then
      if not e.gone and v_n < 99 * 27 then
        v_n := v_n + 1;
        insert into horsegpt.race_entries (card_id, program_no, horse_name, jockey, animal_id, show_entry_id)
        values (p_card, ((v_n - 1) % 99 + 1)::text || case when v_n > 99 then chr(64 + (v_n - 1) / 99) else '' end,
                left(btrim(e.horse_name), 120), left(nullif(btrim(e.rider_name), ''), 80), e.animal_id, e.id);
      end if;
    else
      update horsegpt.race_entries x set horse_name = left(btrim(e.horse_name), 120), jockey = left(nullif(btrim(e.rider_name), ''), 80), animal_id = e.animal_id, scratched = e.gone
       where x.id = e.line and (x.horse_name, x.jockey, x.animal_id, x.scratched) is distinct from (left(btrim(e.horse_name), 120), left(nullif(btrim(e.rider_name), ''), 80), e.animal_id, e.gone);
    end if;
  end loop;
  select string_agg(x.id::text || ':' || x.finish_pos, ',' order by x.id) into v_before from horsegpt.race_entries x where x.card_id = p_card and x.finish_pos is not null;
  with runs as (
    select res.*, res.division is not null as split from horsegpt.results res
     where res.class_id = c.class_id and res.go_round = c.go_round and res.status in ('official', 'corrected') and res.no_time_code is null),
  placed as (
    select r.entry_id, horsegpt.pick_key(r.horse_name, r.rider_name) k,
           case when (select bool_or(split) from runs) and (select count(time_seconds) from runs) > 0
                then case when r.time_seconds > 0 then rank() over (order by nullif(r.time_seconds, 0) nulls last) end
                else r.place end pos from runs r),
  spot as (
    select x.id, (select min(p.pos) from placed p where p.entry_id = x.show_entry_id or (p.entry_id is null and p.k = horsegpt.pick_key(x.horse_name, x.jockey))) pos
      from horsegpt.race_entries x where x.card_id = p_card)
  update horsegpt.race_entries x set finish_pos = case when s.pos <= 30 then s.pos end from spot s
   where x.id = s.id and x.finish_pos is distinct from case when s.pos <= 30 then s.pos end;
  select string_agg(x.id::text || ':' || x.finish_pos, ',' order by x.id) into v_after from horsegpt.race_entries x where x.card_id = p_card and x.finish_pos is not null;
  select exists (select 1 from horsegpt.results res where res.class_id = c.class_id and res.go_round = c.go_round and res.status in ('unofficial', 'official', 'corrected')) into v_any;
  v_final := (cl.status in ('results_in', 'final') or cl.ev_status in ('results_in', 'final'))
             and exists (select 1 from horsegpt.race_entries x where x.card_id = p_card and x.finish_pos = 1);
  update horsegpt.race_cards rc set
      status = case when v_final then 'official' when v_any or rc.status = 'closed' or rc.status = 'official' then 'closed' else 'open' end,
      results_at = case when v_final then coalesce(rc.results_at, now()) end,
      starts_at = case when rc.status = 'open' and now() < rc.starts_at then coalesce(horsegpt.race_show_start(c.class_id), rc.starts_at) else rc.starts_at end
   where rc.id = p_card;
  if v_final and (c.status <> 'official' or v_before is distinct from v_after) then perform horsegpt.race_score_card(p_card);
  elsif not v_final and c.status = 'official' then perform horsegpt.race_score_card(p_card, false); end if;
end $$;

create or replace function horsegpt.race_show_tz(p_class uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select z.name from horsegpt.classes k join horsegpt.events ev on ev.id = k.event_id join pg_catalog.pg_timezone_names z on z.name = ev.timezone where k.id = p_class), 'America/Chicago');
$$;
create or replace function horsegpt.race_show_start(p_class uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select coalesce(k.starts_at, (select min(en.ride_at) from horsegpt.entries en where en.class_id = k.id),
                  (ev.starts_on::timestamp + make_interval(hours => horsegpt.setting_int('race_show_lock_hour', 6)))
                    at time zone horsegpt.race_show_tz(p_class))
    from horsegpt.classes k join horsegpt.events ev on ev.id = k.event_id where k.id = p_class;
$$;

-- A show's office saves entries, results or a class: any race made from it follows. A problem here never stops the office from saving.
create or replace function horsegpt.race_show_try(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform horsegpt.race_show_sync(p_card);
exception when others then raise warning 'race % did not follow its show: %', p_card, sqlerrm;
end $$;
create or replace function horsegpt.race_show_moved()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid;
begin
  if tg_table_name = 'classes' then
    for v_card in select c.id from moved m join horsegpt.race_cards c on c.class_id = m.id loop perform horsegpt.race_show_try(v_card); end loop;
  else
    for v_card in select distinct c.id from moved m join horsegpt.race_cards c on c.class_id = m.class_id loop perform horsegpt.race_show_try(v_card); end loop;
  end if;
  return null;
end $$;
create trigger entries_race_new after insert on horsegpt.entries referencing new table as moved for each statement execute function horsegpt.race_show_moved();
create trigger entries_race_change after update on horsegpt.entries referencing new table as moved for each statement execute function horsegpt.race_show_moved();
create trigger results_race_new after insert on horsegpt.results referencing new table as moved for each statement execute function horsegpt.race_show_moved();
create trigger results_race_change after update on horsegpt.results referencing new table as moved for each statement execute function horsegpt.race_show_moved();
create trigger results_race_gone after delete on horsegpt.results referencing old table as moved for each statement execute function horsegpt.race_show_moved();
create trigger classes_race_change after update on horsegpt.classes referencing new table as moved for each statement execute function horsegpt.race_show_moved();

-- May this member be told this name? Yes when any member could see the class and the line, and nobody involved has blocked the other.
-- Stricter than the race page (staff, teams and admins see more there), so a notice never gives away what the race hides.
-- The last condition asks about p_user, not the caller: this runs while somebody else is saving.
create or replace function horsegpt.race_line_seen_by(p_user uuid, p_entry uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select horsegpt.account_active(p_user) and exists (
    select 1 from horsegpt.race_entries e join horsegpt.race_cards c on c.id = e.card_id
      left join horsegpt.entries en on en.id = e.show_entry_id
      left join horsegpt.classes k on k.id = c.class_id left join horsegpt.events ev on ev.id = c.event_id
      left join horsegpt.profiles pr on pr.id = en.rider_profile_id left join horsegpt.animals a on a.id = en.animal_id
     where e.id = p_entry
       and case when c.source = 'typed' then horsegpt.race_typed_ok(c.id, e.horse_name, e.jockey, e.trainer)
           else en.id is not null and k.show_on_horsegpt and k.revoked_at is null and ev.status <> 'draft' and ev.hidden_at is null
            and (pr.id is null or (pr.visibility = 'members' and pr.hidden_at is null)) and (a.id is null or (a.visibility = 'members' and a.hidden_at is null))
            and not exists (select 1 from horsegpt.suppressions x where (x.target_kind = 'event' and lower(x.value) = ev.id::text)
                  or (x.target_kind = 'horse_name' and lower(x.value) in (lower(en.horse_name), lower(e.horse_name)))
                  or (x.target_kind = 'rider_name' and lower(x.value) in (lower(en.rider_name), lower(e.jockey)))
                  or (x.target_kind = 'rider_profile' and lower(x.value) = pr.id::text) or (x.target_kind = 'animal' and lower(x.value) = a.id::text))
            and not exists (select 1 from horsegpt.blocks b where (b.blocker = p_user and b.blocked in (ev.owner_id, pr.owner_id, a.owner_id))
                  or (b.blocked = p_user and b.blocker in (ev.owner_id, pr.owner_id, a.owner_id)))
            and (horsegpt.is_test_account(p_user) or exists (select 1 from horsegpt.admins ad where ad.user_id = p_user)
                  or not exists (select 1 from unnest(array[ev.owner_id, pr.owner_id, a.owner_id]) o(id) where horsegpt.is_test_account(o.id))) end);
$$;
revoke all on function horsegpt.race_line_seen_by(uuid, uuid) from public, anon, authenticated;

-- Scratched before the race closes: tell everybody who picked that horse, once.
create or replace function horsegpt.race_line_moved()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  if tg_op = 'UPDATE' then
    if new.scratched and not old.scratched and not horsegpt.race_closed(new.card_id) then
      for v_user in select p.user_id from horsegpt.race_picks p where p.card_id = new.card_id
                       and new.id in (p.win_entry, p.place_entry, p.show_entry, p.exacta_first, p.exacta_second) loop
        perform horsegpt.race_tell(v_user, 'race_scratched', new.card_id, p_horse => case when horsegpt.race_line_seen_by(v_user, new.id) then new.horse_name end);
      end loop;
    end if;
  elsif new.show_entry_id is not null and not horsegpt.race_closed(new.card_id) then
    for v_user in select distinct f.user_id from horsegpt.result_follows f
                   where f.alerts and ((f.kind = 'horse' and lower(btrim(f.name)) = lower(new.horse_name)) or (f.kind = 'rider' and lower(btrim(f.name)) = lower(new.jockey))) loop
      continue when not horsegpt.race_line_seen_by(v_user, new.id);
      perform horsegpt.race_tell(v_user, 'race_entered', new.card_id,
        p_horse => case when exists (select 1 from horsegpt.result_follows f where f.user_id = v_user and f.kind = 'horse' and lower(btrim(f.name)) = lower(new.horse_name)) then new.horse_name else new.jockey end);
    end loop;
  end if;
  return null;
end $$;
create index result_follows_name_idx on horsegpt.result_follows (lower(btrim(name)));
create trigger race_entries_told after insert or update of scratched on horsegpt.race_entries for each row execute function horsegpt.race_line_moved();

-- Open picks on a class at a show. Anybody may; the race belongs to the show from then on.
create or replace function horsegpt.race_open_class(p_class uuid, p_round integer default 1)
returns uuid language plpgsql security definer set search_path = '' as $$
declare k record; v_id uuid; v_track text; v_no int; v_start timestamptz; v_try int := 1;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if not horsegpt.flag_on('race_shows') then raise exception 'HG_OFF: picks on shows are off right now' using errcode = '55000'; end if;
  select c.*, ev.name ev_name, ev.starts_on, ev.status ev_status into k from horsegpt.classes c join horsegpt.events ev on ev.id = c.event_id where c.id = p_class;
  if not found or not horsegpt.race_class_ok(p_class) or p_round is null or p_round not between 1 and k.go_rounds then
    raise exception 'HG_NO_CLASS: that class is not here' using errcode = '22023';
  end if;
  select c.id into v_id from horsegpt.race_cards c where c.class_id = p_class and c.go_round = p_round;
  if v_id is not null then return v_id; end if;
  if k.team_event then raise exception 'HG_TEAM_CLASS: team classes have no picks yet' using errcode = '22023'; end if;
  v_start := horsegpt.race_show_start(p_class);
  if k.ev_status not in ('published', 'live') or k.status in ('results_in', 'final') or horsegpt.race_closes_at(v_start, k.starts_on) <= now()
     or k.starts_on > current_date + horsegpt.setting_int('race_show_days', 45) then
    raise exception 'HG_LOCKED: picks on this class are closed' using errcode = '42501';
  end if;
  if (select count(*) from horsegpt.entries e where e.class_id = p_class and e.status not in ('scratched', 'cancelled') and btrim(coalesce(e.horse_name, '')) <> '' and horsegpt.race_line_ok(e.id)) < 2 then
    raise exception 'HG_FEW_ENTRIES: this class needs at least two horses entered' using errcode = '22023';
  end if;
  if horsegpt.race_adds_left() <= 0 then
    raise exception 'HG_RATE_LIMIT: that is all the races for one day; try again tomorrow' using errcode = '54000';
  end if;
  v_track := left(btrim(k.ev_name), 74);
  if char_length(v_track) < 2 then v_track := v_track || ' show'; end if;
  loop
    select coalesce(max(c.race_no), 0) + 1 into v_no from horsegpt.race_cards c where lower(btrim(c.track)) = lower(v_track) and c.race_date = (v_start at time zone horsegpt.race_show_tz(p_class))::date;
    exit when v_no <= 30;
    v_try := v_try + 1; v_track := left(btrim(k.ev_name), 74) || ' ' || v_try;
  end loop;
  insert into horsegpt.race_cards (created_by, track, race_date, race_no, surface, race_type, discipline, starts_at, tz, source, event_id, class_id, go_round)
  values ((select auth.uid()), v_track, (v_start at time zone horsegpt.race_show_tz(p_class))::date, v_no, 'other', left(k.name, 60),
          coalesce(nullif(btrim(k.discipline), ''), k.kind), v_start, horsegpt.race_show_tz(p_class), 'show', k.event_id, p_class, p_round)
  returning id into v_id;
  perform horsegpt.race_show_sync(v_id);
  return v_id;
exception when unique_violation then
  select c.id into v_id from horsegpt.race_cards c where c.class_id = p_class and c.go_round = p_round;
  if v_id is null then raise; end if;
  return v_id;
end $$;
create or replace function horsegpt.race_show_classes(p_event uuid default null)
returns table (class_id uuid, event_id uuid, event_name text, slug text, city text, state text, starts_on date, class_name text, discipline text, starts_at timestamptz, entries integer, card_id uuid)
language sql stable security definer set search_path = '' as $$
  select k.id, ev.id, ev.name, ev.slug, ev.city, ev.state, ev.starts_on, k.name, coalesce(nullif(btrim(k.discipline), ''), k.kind), k.starts_at, n.n,
         (select c.id from horsegpt.race_cards c where c.class_id = k.id order by c.go_round limit 1)
    from horsegpt.events ev join horsegpt.classes k on k.event_id = ev.id
    cross join lateral (select count(*)::int n from horsegpt.entries e where e.class_id = k.id and e.status not in ('scratched', 'cancelled') and btrim(coalesce(e.horse_name, '')) <> '') n
   where horsegpt.race_on() and horsegpt.flag_on('race_shows') and (p_event is null or ev.id = p_event) and ev.status in ('published', 'live') and not k.team_event
     and ev.starts_on between current_date - 7 and current_date + horsegpt.setting_int('race_show_days', 45)
     and k.status not in ('results_in', 'final') and n.n >= 2 and horsegpt.race_class_ok(k.id)
     and horsegpt.race_closes_at(horsegpt.race_show_start(k.id), ev.starts_on) > now()
   order by ev.starts_on, ev.name, k.sort, k.name limit 200;
$$;

-- Every leaderboard: one race, any days, a track, a discipline, friends, the members you follow, or one league. "Was" is the place before the last day.
create or replace function horsegpt.race_board(p_from date, p_to date, p_card uuid default null, p_track text default null, p_discipline text default null,
  p_scope text default 'all', p_group uuid default null, p_sort text default 'points', p_least integer default 1)
returns table (place integer, user_id uuid, name text, handle text, is_me boolean, races integer, points integer, winners integer, win_picks integer, exactas integer, was_place integer)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) id),
  cards as materialized (
    select c.id, c.track, c.discipline from horsegpt.race_cards c
     where (p_card is null or c.id = p_card) and exists (select 1 from horsegpt.race_scores s where s.card_id = c.id and s.race_date between p_from and p_to)
       and (c.class_id is null or horsegpt.race_class_ok(c.class_id))),
  rows_in as (
    select s.*, s.race_date >= p_to as today from horsegpt.race_scores s join cards c on c.id = s.card_id
     where horsegpt.is_member() and horsegpt.race_on() and s.race_date between p_from and p_to and not s.held
       and (p_card is null or s.card_id = p_card)
       and (p_track is null or lower(btrim(c.track)) = lower(btrim(p_track)))
       and (p_discipline is null or lower(c.discipline) = lower(p_discipline))
       and (p_group is null or (horsegpt.group_visible(p_group) and exists (select 1 from horsegpt.group_members m where m.group_id = p_group and m.user_id = s.user_id and m.status = 'active')))
       and case p_scope when 'friends' then s.user_id = (select id from me) or horsegpt.are_friends((select id from me), s.user_id)
                        when 'following' then s.user_id = (select id from me) or horsegpt.follows_member((select id from me), s.user_id) else true end),
  per as (
    select r.user_id u, count(*)::int races, sum(r.points)::int pts, count(*) filter (where r.win_hit)::int wins, count(*) filter (where r.win_pick)::int tries,
           count(*) filter (where r.exacta_hit)::int ex, coalesce(sum(r.points) filter (where not r.today), 0)::int before, count(*) filter (where not r.today)::int races_before
      from rows_in r group by r.user_id),
  seen as (select p.*, case p_sort when 'winners' then p.wins::numeric when 'share' then p.wins::numeric / nullif(p.tries, 0) else p.pts end k
             from per p where p.tries >= case when p_sort = 'share' then greatest(1, p_least) else 0 end and horsegpt.race_player_open(p.u)),
  ranked as (select s.*, (rank() over (order by s.k desc nulls last))::int pl,
                    case when p_card is null and p_sort = 'points' and s.races_before > 0 then (rank() over (partition by s.races_before > 0 order by s.before desc))::int end was
               from seen s)
  select r.pl, r.u, horsegpt.safe_name(r.u), (select h.handle from horsegpt.member_handles(array[r.u]) h), r.u = (select id from me), r.races, r.pts, r.wins, r.tries, r.ex, r.was
    from ranked r where r.pl <= horsegpt.setting_int('race_board_shown', 100) or r.u = (select id from me)
   order by r.pl, r.wins desc, r.races, r.u limit horsegpt.setting_int('race_board_shown', 100) + 1;
$$;

create or replace function horsegpt.race_vote(p_card uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_day date;
begin
  if not horsegpt.race_on() then raise exception 'HG_OFF: Race picks is switched off right now' using errcode = '55000'; end if;
  if not horsegpt.is_member() or not horsegpt.flag_on('race_votes') then raise exception 'HG_OFF: voting is off right now' using errcode = '42501'; end if;
  select c.race_date into v_day from horsegpt.race_cards c where c.id = p_card and c.status = 'official' and (c.class_id is null or horsegpt.race_class_ok(c.class_id));
  if v_day is null then raise exception 'HG_NOT_RUN: vote once the results are in' using errcode = '22023'; end if;
  insert into horsegpt.race_votes (card_id, user_id, race_date) values (p_card, (select auth.uid()), v_day)
  on conflict (user_id, race_date) do update set card_id = excluded.card_id, created_at = now();
end $$;
create or replace function horsegpt.race_vote_counts(p_from date, p_to date)
returns table (card_id uuid, race_date date, votes integer, mine boolean) language sql stable security definer set search_path = '' as $$
  select v.card_id, v.race_date, count(*)::int, bool_or(v.user_id = (select auth.uid())) from horsegpt.race_votes v join horsegpt.race_cards c on c.id = v.card_id
   where horsegpt.is_member() and horsegpt.race_on() and horsegpt.flag_on('race_votes') and v.race_date between p_from and p_to and (c.class_id is null or horsegpt.race_class_ok(c.class_id))
   group by v.card_id, v.race_date;
$$;

-- Races ahead with a horse or rider the member follows on Results. It goes by the exact name.
create or replace function horsegpt.race_followed(p_from date)
returns table (card_id uuid, entry_id uuid, horse_name text, rider_name text, followed text) language sql stable set search_path = '' as $$
  select e.card_id, e.id, e.horse_name, e.jockey, f.name
    from horsegpt.result_follows f join horsegpt.race_entries e
      on (f.kind = 'horse' and lower(btrim(e.horse_name)) = lower(btrim(f.name))) or (f.kind = 'rider' and lower(btrim(e.jockey)) = lower(btrim(f.name)))
    join horsegpt.race_cards c on c.id = e.card_id
   where f.user_id = (select auth.uid()) and c.race_date >= p_from and c.status <> 'official' and not e.scratched
   order by c.race_date, c.starts_at nulls last limit 100;
$$;
create index race_entries_horse_idx on horsegpt.race_entries (lower(btrim(horse_name)));
create index race_entries_jockey_idx on horsegpt.race_entries (lower(btrim(jockey)));

-- A pick carries the same name as the leaderboards (a young rider keeps their safe name), so one member no longer shows under two names on one page.
create or replace function horsegpt.race_card_picks(p_card uuid)
returns table (id uuid, user_id uuid, who text, is_me boolean, win_entry uuid, place_entry uuid, show_entry uuid, exacta_first uuid, exacta_second uuid, note text, updated_at timestamptz)
language sql stable set search_path = '' as $$
  select p.id, p.user_id, horsegpt.safe_name(p.user_id), p.user_id = (select auth.uid()), p.win_entry, p.place_entry,
         p.show_entry, p.exacta_first, p.exacta_second, p.note, p.updated_at
  from horsegpt.race_picks p where p.card_id = p_card
  order by (p.user_id = (select auth.uid())) desc, p.updated_at desc
  limit 500;
$$;

-- How close a member's own scores came to the judges', for every run at a show.
create or replace function horsegpt.fan_judge_board(p_event uuid)
returns table (place integer, name text, is_me boolean, runs integer, points integer) language sql stable security definer set search_path = '' as $$
  with step as (select greatest(coalesce((select (s.value #>> '{}')::numeric from horsegpt.system_settings s where s.key = 'judge_points_step'), 0.5), 0.1) v),
  per as (select f.user_id u, count(*)::int n, sum(greatest(0, horsegpt.setting_int('judge_points_max', 5) - ceil(abs(f.score - r.score) / (select v from step))))::int pts
            from horsegpt.fan_scores f join horsegpt.results r on r.id = f.result_id
           where r.event_id = p_event and r.score is not null and r.status in ('official', 'corrected') and horsegpt.result_visible(r.id) group by f.user_id)
  select (rank() over (order by p.pts desc))::int, horsegpt.safe_name(p.u), p.u = (select auth.uid()), p.n, p.pts from per p
   where horsegpt.race_on() and horsegpt.can_view_event(p_event) and horsegpt.race_player_open(p.u) order by p.pts desc, p.n limit horsegpt.setting_int('race_board_shown', 100);
$$;

-- For the timed job only: catch up with shows, and tell members their race is close (its switch starts off).
create or replace function horsegpt.svc_race_tick(p_limit integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_user uuid; v_shows int := 0; v_told int := 0; v_most int := least(coalesce(p_limit, 200), horsegpt.setting_int('race_tell_batch', 200));
begin
  if not horsegpt.race_on() then return jsonb_build_object('shows', 0, 'told', 0); end if;
  for v_card in select c.id from horsegpt.race_cards c where c.source = 'show' and c.status <> 'official' and c.race_date between current_date - 30 and current_date + 1 order by c.updated_at limit v_most loop
    perform horsegpt.race_show_sync(v_card); v_shows := v_shows + 1;
  end loop;
  if horsegpt.flag_on('race_soon_notices') then
    for v_card in select c.id from horsegpt.race_cards c where c.status = 'open' and c.soon_told_at is null and c.starts_at > now()
                     and c.starts_at <= now() + make_interval(mins => horsegpt.setting_int('race_soon_minutes', 15)) order by c.starts_at limit v_most for update skip locked loop
      update horsegpt.race_cards set soon_told_at = now() where id = v_card;
      for v_user in select p.user_id from horsegpt.race_picks p where p.card_id = v_card loop
        perform horsegpt.race_tell(v_user, 'race_soon', v_card); v_told := v_told + 1;
      end loop;
    end loop;
  end if;
  return jsonb_build_object('shows', v_shows, 'told', v_told);
end $$;

revoke all on function horsegpt.race_results_save(uuid, jsonb), horsegpt.race_score_card(uuid, boolean), horsegpt.race_tell(uuid, text, uuid, integer, boolean, text), horsegpt.race_confirm(uuid, boolean),
  horsegpt.race_confirm_counts(uuid), horsegpt.race_show_sync(uuid), horsegpt.race_show_start(uuid), horsegpt.race_show_moved(), horsegpt.race_line_moved(), horsegpt.race_show_try(uuid), horsegpt.race_show_tz(uuid),
  horsegpt.race_open_class(uuid, integer), horsegpt.race_show_classes(uuid), horsegpt.race_board(date, date, uuid, text, text, text, uuid, text, integer),
  horsegpt.race_vote(uuid), horsegpt.race_vote_counts(date, date), horsegpt.race_followed(date), horsegpt.fan_judge_board(uuid), horsegpt.svc_race_tick(integer)
  from public, anon, authenticated;
grant execute on function horsegpt.race_results_save(uuid, jsonb), horsegpt.race_confirm(uuid, boolean), horsegpt.race_confirm_counts(uuid), horsegpt.race_open_class(uuid, integer),
  horsegpt.race_show_classes(uuid), horsegpt.race_board(date, date, uuid, text, text, text, uuid, text, integer), horsegpt.race_vote(uuid),
  horsegpt.race_vote_counts(date, date), horsegpt.race_followed(date), horsegpt.fan_judge_board(uuid) to authenticated, service_role;
grant execute on function horsegpt.svc_race_tick(integer) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('race_scores', 'id', '{id}', 'entry_run_result', 'race_score', null, null, 'user_id', 'belongs_to', true, true, 'A member''s points in one race, made a node when first looked up'),
  ('race_confirms', 'id', '{id}', 'entry_run_result', 'race_confirm', null, null, 'user_id', 'belongs_to', true, true, 'A member''s word on typed results, made a node when first looked up'),
  ('race_votes', 'id', '{id}', 'entry_run_result', 'race_vote', null, null, 'user_id', 'belongs_to', true, true, 'A vote for the race of the day, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger race_scores_node after delete on horsegpt.race_scores for each row execute function core.sync_node_trigger();
create trigger race_confirms_node after delete on horsegpt.race_confirms for each row execute function core.sync_node_trigger();
create trigger race_votes_node after delete on horsegpt.race_votes for each row execute function core.sync_node_trigger();
-- Races that already have results get their points now, without telling anybody.
select horsegpt.race_score_card(c.id, false) from horsegpt.race_cards c where c.status = 'official';

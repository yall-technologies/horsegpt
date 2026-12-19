-- StatBook recognition and fan games: Phase 3 Track C, change files RS-C16 (arenas, records, regulars, badges),
-- RS-C17 (friend and barn challenges) and RS-C18 (fan picks, votes and trivia). Points only, ever: no table here has a
-- money column, and none can be added by a member (BET-1: no real-money bets, odds for money or bet links, ever).
-- Additive: new tables, views and functions only. Undo: undo/UNDO_20261219073400_horsegpt_statbook_recognition_games.sql.
-- Touches only horsegpt.

-- 1. Arenas (RS-C16): pen size, ground and pattern notes as data; events tied to an arena; records and regulars views.
create table horsegpt.arenas (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  city text check (city is null or char_length(city) <= 80),
  state text check (state is null or char_length(state) <= 40),
  pen_size text check (pen_size is null or char_length(pen_size) <= 60),
  ground text check (ground is null or char_length(ground) <= 120),
  pattern_notes text check (pattern_notes is null or char_length(pattern_notes) <= 500),
  profile_id uuid references horsegpt.profiles (id) on delete set null,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table horsegpt.arenas owner to postgres;
alter table horsegpt.arenas enable row level security;
alter table horsegpt.arenas force row level security;
revoke all on horsegpt.arenas from public, anon, authenticated;
grant select on horsegpt.arenas to anon, authenticated;
grant all on horsegpt.arenas to service_role;
create policy arenas_read on horsegpt.arenas for select to authenticated using (true);
create policy arenas_public on horsegpt.arenas for select to anon using (horsegpt.results_switch_on('visitors_results'));

create table horsegpt.arena_events (
  arena_id uuid not null references horsegpt.arenas (id) on delete cascade,
  event_id uuid not null references horsegpt.events (id) on delete cascade,
  primary key (arena_id, event_id)
);
alter table horsegpt.arena_events owner to postgres;
alter table horsegpt.arena_events enable row level security;
alter table horsegpt.arena_events force row level security;
revoke all on horsegpt.arena_events from public, anon, authenticated;
grant select on horsegpt.arena_events to anon, authenticated;
grant all on horsegpt.arena_events to service_role;
create policy arena_events_read on horsegpt.arena_events for select to authenticated using (true);
create policy arena_events_public on horsegpt.arena_events for select to anon using (horsegpt.results_switch_on('visitors_results'));

-- Admins and the event's producer edit an arena and tie their events to it; logged.
create function horsegpt.save_arena(p_arena jsonb, p_event uuid) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p_arena ->> 'id', '')::uuid; v_before jsonb;
begin
  if not (horsegpt.is_admin() or (p_event is not null and horsegpt.can_run_event(p_event))) then
    raise exception 'Only an admin or the event''s producer can edit an arena' using errcode = '42501';
  end if;
  if v_id is not null then select to_jsonb(a) into v_before from horsegpt.arenas a where a.id = v_id for update; end if;
  insert into horsegpt.arenas as a (id, name, city, state, pen_size, ground, pattern_notes, updated_by)
  values (coalesce(v_id, gen_random_uuid()), p_arena ->> 'name', p_arena ->> 'city', p_arena ->> 'state', p_arena ->> 'pen_size',
          p_arena ->> 'ground', p_arena ->> 'pattern_notes', (select auth.uid()))
  on conflict (id) do update set name = excluded.name, city = excluded.city, state = excluded.state, pen_size = excluded.pen_size,
    ground = excluded.ground, pattern_notes = excluded.pattern_notes, updated_by = excluded.updated_by, updated_at = now()
  returning id into v_id;
  if p_event is not null then
    insert into horsegpt.arena_events (arena_id, event_id) values (v_id, p_event) on conflict do nothing;
  end if;
  perform horsegpt.audit_write('results.arena', 'arena', v_id::text, v_before,
    (select to_jsonb(a) from horsegpt.arenas a where a.id = v_id), null);
  return v_id;
end $$;
alter function horsegpt.save_arena(jsonb, uuid) owner to postgres;
revoke all on function horsegpt.save_arena(jsonb, uuid) from public, anon;
grant execute on function horsegpt.save_arena(jsonb, uuid) to authenticated, service_role;

-- Arena records: fastest time per arena, discipline and season among runs the reader may see (security_invoker, so
-- every run rule applies). Pen size and ground ride along; the app shows a record only after results_record_min_runs.
create view horsegpt.arena_records with (security_invoker = true) as
  select ae.arena_id, r.discipline, extract(year from r.run_on)::int as season, count(*)::int as runs,
         min(r.time_seconds) as best_time,
         (array_agg(r.id order by r.time_seconds asc))[1] as best_run_id,
         (array_agg(r.horse_name order by r.time_seconds asc))[1] as best_horse,
         (array_agg(r.rider_name order by r.time_seconds asc))[1] as best_rider
    from horsegpt.app_runs r
    join horsegpt.arena_events ae on ae.event_id = r.event_id
   where r.time_seconds is not null and r.time_seconds > 0 and r.verification <> 'rejected'
   group by ae.arena_id, r.discipline, extract(year from r.run_on);
alter view horsegpt.arena_records owner to postgres;
revoke all on horsegpt.arena_records from public, anon, authenticated;
grant select on horsegpt.arena_records to anon, authenticated, service_role;

-- Arena regulars: runs per rider at an arena inside the Admin window (results_regular_window_days).
create view horsegpt.arena_regulars with (security_invoker = true) as
  select ae.arena_id, r.owner_id as member_id, max(r.rider_name) as rider_name, count(*)::int as runs, max(r.run_on) as last_run
    from horsegpt.app_runs r
    join horsegpt.arena_events ae on ae.event_id = r.event_id
   where r.run_on >= current_date - (select (s.value #>> '{}')::int from horsegpt.system_settings s where s.key = 'results_regular_window_days')
   group by ae.arena_id, r.owner_id;
alter view horsegpt.arena_regulars owner to postgres;
revoke all on horsegpt.arena_regulars from public, anon, authenticated;
grant select on horsegpt.arena_regulars to authenticated, service_role;

-- Badges earned (the server awards them); public by default with the member's own setting; a member can hide one.
create table horsegpt.result_badges (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  ref text check (ref is null or char_length(ref) <= 200),
  label text not null check (char_length(label) between 2 and 120),
  earned_at timestamptz not null default now(),
  hidden boolean not null default false,
  audience text not null default horsegpt.result_audience_default('badges') check (audience in ('public', 'members', 'team', 'owner')),
  unique (member_id, kind, ref)
);
alter table horsegpt.result_badges owner to postgres;
alter table horsegpt.result_badges enable row level security;
alter table horsegpt.result_badges force row level security;
revoke all on horsegpt.result_badges from public, anon, authenticated;
grant select on horsegpt.result_badges to anon, authenticated;
grant update (hidden, audience) on horsegpt.result_badges to authenticated;
grant all on horsegpt.result_badges to service_role;
create policy member_badges_own on horsegpt.result_badges for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
create policy member_badges_own_edit on horsegpt.result_badges for update to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()));
create policy member_badges_read on horsegpt.result_badges for select to authenticated
  using (not hidden and audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id));
create policy member_badges_public on horsegpt.result_badges for select to anon
  using (not hidden and audience = 'public' and horsegpt.results_switch_on('visitors_results') and horsegpt.results_owner_active(member_id));

create function horsegpt.award_badge(p_member uuid, p_kind text, p_ref text, p_label text) returns boolean
  language plpgsql security definer set search_path = '' as $$
begin
  if not horsegpt.results_switch_on('results_badges') then return false; end if;
  if not exists (select 1 from horsegpt.results_lists l where l.list_key = 'badge_kinds' and l.item_key = p_kind and l.enabled) then
    raise exception 'HG_BAD_VALUE: unknown badge' using errcode = '22023';
  end if;
  insert into horsegpt.result_badges (member_id, kind, ref, label) values (p_member, p_kind, p_ref, left(p_label, 120))
  on conflict (member_id, kind, ref) do nothing;
  return found;
end $$;
alter function horsegpt.award_badge(uuid, text, text, text) owner to postgres;
revoke all on function horsegpt.award_badge(uuid, text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.award_badge(uuid, text, text, text) to service_role;

-- 2. Challenges (RS-C17): friend or barn challenges, points only. Public by default with the creator's setting.
create table horsegpt.result_challenges (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null default auth.uid(),
  title text not null check (char_length(btrim(title)) between 2 and 120),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  starts_on date not null,
  ends_on date not null,
  barn_profile_id uuid references horsegpt.profiles (id) on delete set null,
  audience text not null default horsegpt.result_audience_default('challenges') check (audience in ('public', 'members', 'team', 'owner')),
  scored_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
alter table horsegpt.result_challenges owner to postgres;
alter table horsegpt.result_challenges enable row level security;
alter table horsegpt.result_challenges force row level security;
revoke all on horsegpt.result_challenges from public, anon, authenticated;
grant select on horsegpt.result_challenges to anon, authenticated;
grant all on horsegpt.result_challenges to service_role;

create table horsegpt.challenge_members (
  challenge_id uuid not null references horsegpt.result_challenges (id) on delete cascade,
  member_id uuid not null,
  points numeric(12, 2) not null default 0,
  joined_at timestamptz not null default now(),
  primary key (challenge_id, member_id)
);
alter table horsegpt.challenge_members owner to postgres;
alter table horsegpt.challenge_members enable row level security;
alter table horsegpt.challenge_members force row level security;
revoke all on horsegpt.challenge_members from public, anon, authenticated;
grant select on horsegpt.challenge_members to anon, authenticated;
grant all on horsegpt.challenge_members to service_role;

create function horsegpt.challenge_visible(p_challenge uuid) returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.result_challenges c where c.id = p_challenge and (
      c.creator_id = (select auth.uid()) or horsegpt.is_admin()
   or exists (select 1 from horsegpt.challenge_members m where m.challenge_id = c.id and m.member_id = (select auth.uid()))
   or (c.audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(c.creator_id))
   or (c.audience = 'public' and (select auth.uid()) is null and horsegpt.results_switch_on('visitors_results'))));
$$;
alter function horsegpt.challenge_visible(uuid) owner to postgres;
revoke all on function horsegpt.challenge_visible(uuid) from public;
grant execute on function horsegpt.challenge_visible(uuid) to anon, authenticated, service_role;
create policy challenges_read on horsegpt.result_challenges for select to anon, authenticated using (horsegpt.challenge_visible(id));
create policy challenge_members_read on horsegpt.challenge_members for select to anon, authenticated using (horsegpt.challenge_visible(challenge_id));

create function horsegpt.start_challenge(p_title text, p_kind text, p_starts date, p_ends date, p_barn uuid, p_audience text) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to start a challenge' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_challenges') then raise exception 'HG_OFF: challenges are paused' using errcode = '22023'; end if;
  if not exists (select 1 from horsegpt.results_lists l where l.list_key = 'challenge_kinds' and l.item_key = p_kind and l.enabled) then
    raise exception 'HG_BAD_VALUE: pick a challenge kind' using errcode = '22023';
  end if;
  insert into horsegpt.result_challenges (title, kind, starts_on, ends_on, barn_profile_id, audience)
  values (left(btrim(p_title), 120), p_kind, p_starts, p_ends, p_barn, coalesce(p_audience, horsegpt.result_audience_default('challenges')))
  returning id into v_id;
  insert into horsegpt.challenge_members (challenge_id, member_id) values (v_id, (select auth.uid()));
  return v_id;
end $$;
alter function horsegpt.start_challenge(text, text, date, date, uuid, text) owner to postgres;
revoke all on function horsegpt.start_challenge(text, text, date, date, uuid, text) from public, anon;
grant execute on function horsegpt.start_challenge(text, text, date, date, uuid, text) to authenticated, service_role;

create function horsegpt.join_challenge(p_challenge uuid) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_max jsonb; v_n int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to join' using errcode = '42501'; end if;
  if not horsegpt.challenge_visible(p_challenge) then raise exception 'HG_NOT_FOUND: no such challenge' using errcode = '22023'; end if;
  select s.value into v_max from horsegpt.system_settings s where s.key = 'results_challenge_members_max';
  select count(*) into v_n from horsegpt.challenge_members where challenge_id = p_challenge;
  if v_max is not null and jsonb_typeof(v_max) = 'number' and v_n >= (v_max #>> '{}')::int then
    raise exception 'HG_LIMIT: this challenge is full' using errcode = '22023';
  end if;
  insert into horsegpt.challenge_members (challenge_id, member_id) values (p_challenge, (select auth.uid())) on conflict do nothing;
end $$;
alter function horsegpt.join_challenge(uuid) owner to postgres;
revoke all on function horsegpt.join_challenge(uuid) from public, anon;
grant execute on function horsegpt.join_challenge(uuid) to authenticated, service_role;

-- Points from each member's own runs inside the window: most runs, most checks, best time (fewer seconds, more points)
-- or fan points. Anyone who can see the challenge can ask for a fresh score.
create function horsegpt.score_challenge(p_challenge uuid) returns int
  language plpgsql security definer set search_path = '' as $$
declare c horsegpt.result_challenges%rowtype; v_n int;
begin
  select * into c from horsegpt.result_challenges where id = p_challenge;
  if not found or not horsegpt.challenge_visible(p_challenge) then raise exception 'HG_NOT_FOUND: no such challenge' using errcode = '22023'; end if;
  update horsegpt.challenge_members m set points = coalesce((
    select case c.kind
      when 'most_runs' then count(*)::numeric
      when 'most_checks' then (count(*) filter (where r.money_cents > 0))::numeric
      when 'best_time' then case when min(r.time_seconds) > 0 then round(1000 / min(r.time_seconds), 2) else 0 end
      else 0 end
      from horsegpt.app_runs r
     where r.owner_id = m.member_id and r.run_on between c.starts_on and c.ends_on and r.verification <> 'rejected'), 0)
   where m.challenge_id = p_challenge and c.kind in ('most_runs', 'most_checks', 'best_time');
  update horsegpt.challenge_members m set points = coalesce((
    select sum(e.points) from horsegpt.fan_pick_entries e join horsegpt.fan_picks p on p.id = e.pick_id
     where e.member_id = m.member_id and p.locks_at::date between c.starts_on and c.ends_on), 0)
   where m.challenge_id = p_challenge and c.kind = 'most_points';
  get diagnostics v_n = row_count;
  update horsegpt.result_challenges set scored_at = now() where id = p_challenge;
  return v_n;
end $$;

-- 3. Fan games (RS-C18): pick the winner or top 5, vote for run of the night, daily trivia. Points only.
create table horsegpt.fan_picks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 2 and 160),
  event_ref text not null check (char_length(event_ref) between 1 and 200),
  class_name text check (class_name is null or char_length(class_name) <= 120),
  choices text[] not null check (cardinality(choices) between 2 and 500),
  opens_at timestamptz not null default now(),
  locks_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'scored')),
  winner text,
  top5 text[] check (top5 is null or cardinality(top5) <= 5),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table horsegpt.fan_picks owner to postgres;
alter table horsegpt.fan_picks enable row level security;
alter table horsegpt.fan_picks force row level security;
revoke all on horsegpt.fan_picks from public, anon, authenticated;
grant select on horsegpt.fan_picks to anon, authenticated;
grant all on horsegpt.fan_picks to service_role;
create policy fan_picks_read on horsegpt.fan_picks for select to authenticated using (true);
create policy fan_picks_public on horsegpt.fan_picks for select to anon using (horsegpt.results_switch_on('visitors_results'));

create table horsegpt.fan_pick_entries (
  pick_id uuid not null references horsegpt.fan_picks (id) on delete cascade,
  member_id uuid not null default auth.uid(),
  choice_win text not null check (char_length(choice_win) <= 160),
  choice_top5 text[] not null default '{}' check (cardinality(choice_top5) <= 5),
  points int not null default 0 check (points >= 0),
  audience text not null default horsegpt.result_audience_default('picks') check (audience in ('public', 'members', 'team', 'owner')),
  created_at timestamptz not null default now(),
  primary key (pick_id, member_id)
);
alter table horsegpt.fan_pick_entries owner to postgres;
alter table horsegpt.fan_pick_entries enable row level security;
alter table horsegpt.fan_pick_entries force row level security;
revoke all on horsegpt.fan_pick_entries from public, anon, authenticated;
grant select on horsegpt.fan_pick_entries to anon, authenticated;
grant all on horsegpt.fan_pick_entries to service_role;
create policy fan_pick_entries_own on horsegpt.fan_pick_entries for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());
create policy fan_pick_entries_read on horsegpt.fan_pick_entries for select to authenticated
  using (audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id));
create policy fan_pick_entries_public on horsegpt.fan_pick_entries for select to anon
  using (audience = 'public' and horsegpt.results_switch_on('visitors_results') and horsegpt.results_owner_active(member_id));

-- A pick saves only while open and before the lock (Admin results_picks_lock_minutes before locks_at); a late one is refused.
create function horsegpt.make_fan_pick(p_pick uuid, p_win text, p_top5 text[]) returns void
  language plpgsql security definer set search_path = '' as $$
declare p horsegpt.fan_picks%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to play' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_fan_picks') then raise exception 'HG_OFF: picks are paused' using errcode = '22023'; end if;
  select * into p from horsegpt.fan_picks where id = p_pick;
  if not found then raise exception 'HG_NOT_FOUND: no such pick' using errcode = '22023'; end if;
  if p.status <> 'open' or now() >= p.locks_at - make_interval(mins => horsegpt.results_setting_int('results_picks_lock_minutes')) then
    raise exception 'HG_LOCKED: picks are locked for this one' using errcode = '22023';
  end if;
  if not (p_win = any (p.choices)) or exists (select 1 from unnest(coalesce(p_top5, '{}')) x where not (x = any (p.choices))) then
    raise exception 'HG_BAD_VALUE: pick from the list' using errcode = '22023';
  end if;
  insert into horsegpt.fan_pick_entries (pick_id, choice_win, choice_top5) values (p_pick, p_win, coalesce(p_top5, '{}'))
  on conflict (pick_id, member_id) do update set choice_win = excluded.choice_win, choice_top5 = excluded.choice_top5, created_at = now();
end $$;
alter function horsegpt.make_fan_pick(uuid, text, text[]) owner to postgres;
revoke all on function horsegpt.make_fan_pick(uuid, text, text[]) from public, anon;
grant execute on function horsegpt.make_fan_pick(uuid, text, text[]) to authenticated, service_role;

-- Admins open a pick from real entries and score it from the official result (points from Admin settings); logged.
create function horsegpt.admin_open_fan_pick(p_title text, p_event_ref text, p_class text, p_choices text[], p_locks timestamptz) returns uuid
  language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can open picks' using errcode = '42501'; end if;
  insert into horsegpt.fan_picks (title, event_ref, class_name, choices, locks_at)
  values (left(btrim(p_title), 160), p_event_ref, p_class, p_choices, p_locks) returning id into v_id;
  perform horsegpt.audit_write('results.fan_pick_open', 'fan_pick', v_id::text, null, jsonb_build_object('title', p_title), null);
  return v_id;
end $$;
alter function horsegpt.admin_open_fan_pick(text, text, text, text[], timestamptz) owner to postgres;
revoke all on function horsegpt.admin_open_fan_pick(text, text, text, text[], timestamptz) from public, anon;
grant execute on function horsegpt.admin_open_fan_pick(text, text, text, text[], timestamptz) to authenticated, service_role;

create function horsegpt.admin_score_fan_pick(p_pick uuid, p_winner text, p_top5 text[]) returns int
  language plpgsql security definer set search_path = '' as $$
declare v_n int; v_win int := horsegpt.results_setting_int('results_pick_points_win');
        v_top int := horsegpt.results_setting_int('results_pick_points_top5');
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can score picks' using errcode = '42501'; end if;
  update horsegpt.fan_picks set status = 'scored', winner = p_winner, top5 = p_top5 where id = p_pick;
  update horsegpt.fan_pick_entries e
     set points = (case when e.choice_win = p_winner then v_win else 0 end)
                + v_top * (select count(*) from unnest(e.choice_top5) x where x = any (coalesce(p_top5, '{}')))::int
   where e.pick_id = p_pick;
  get diagnostics v_n = row_count;
  perform horsegpt.audit_write('results.fan_pick_scored', 'fan_pick', p_pick::text, null,
                               jsonb_build_object('winner', p_winner, 'top5', p_top5), null);
  return v_n;
end $$;
alter function horsegpt.admin_score_fan_pick(uuid, text, text[]) owner to postgres;
revoke all on function horsegpt.admin_score_fan_pick(uuid, text, text[]) from public, anon;
grant execute on function horsegpt.admin_score_fan_pick(uuid, text, text[]) to authenticated, service_role;

alter function horsegpt.score_challenge(uuid) owner to postgres;
revoke all on function horsegpt.score_challenge(uuid) from public;
grant execute on function horsegpt.score_challenge(uuid) to anon, authenticated, service_role;

create table horsegpt.fan_votes (
  event_ref text not null check (char_length(event_ref) between 1 and 200),
  member_id uuid not null default auth.uid(),
  run_ref text not null check (char_length(run_ref) between 1 and 200),
  created_at timestamptz not null default now(),
  primary key (event_ref, member_id)
);
alter table horsegpt.fan_votes owner to postgres;
alter table horsegpt.fan_votes enable row level security;
alter table horsegpt.fan_votes force row level security;
revoke all on horsegpt.fan_votes from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.fan_votes to authenticated;
grant all on horsegpt.fan_votes to service_role;
create policy fan_votes_own on horsegpt.fan_votes for all to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and horsegpt.is_member()
    and horsegpt.results_switch_on('results_fan_votes'));

-- Vote totals for run of the night (anyone may see the tally, never who voted).
create function horsegpt.fan_vote_tally(p_event text) returns table (run_ref text, votes int)
  language sql stable security definer set search_path = '' as $$
  select v.run_ref, count(*)::int from horsegpt.fan_votes v where v.event_ref = p_event group by v.run_ref order by 2 desc;
$$;
alter function horsegpt.fan_vote_tally(text) owner to postgres;
revoke all on function horsegpt.fan_vote_tally(text) from public;
grant execute on function horsegpt.fan_vote_tally(text) to anon, authenticated, service_role;

create table horsegpt.trivia_questions (
  id uuid primary key default gen_random_uuid(),
  asked_on date not null,
  question text not null check (char_length(question) between 5 and 300),
  choices text[] not null check (cardinality(choices) between 2 and 6),
  answer_index int not null check (answer_index between 0 and 5),
  source_ref text not null check (char_length(source_ref) between 1 and 300),
  created_at timestamptz not null default now()
);
alter table horsegpt.trivia_questions owner to postgres;
alter table horsegpt.trivia_questions enable row level security;
alter table horsegpt.trivia_questions force row level security;
revoke all on horsegpt.trivia_questions from public, anon, authenticated;
-- Members see the question and choices; the answer only through answer_trivia after they answer.
grant select (id, asked_on, question, choices, source_ref, created_at) on horsegpt.trivia_questions to anon, authenticated;
grant all on horsegpt.trivia_questions to service_role;
create policy trivia_questions_read on horsegpt.trivia_questions for select to authenticated using (asked_on <= current_date);
create policy trivia_questions_public on horsegpt.trivia_questions for select to anon
  using (asked_on <= current_date and horsegpt.results_switch_on('visitors_results'));

create table horsegpt.trivia_answers (
  question_id uuid not null references horsegpt.trivia_questions (id) on delete cascade,
  member_id uuid not null default auth.uid(),
  choice int not null check (choice between 0 and 5),
  correct boolean not null,
  points int not null default 0 check (points >= 0),
  created_at timestamptz not null default now(),
  primary key (question_id, member_id)
);
alter table horsegpt.trivia_answers owner to postgres;
alter table horsegpt.trivia_answers enable row level security;
alter table horsegpt.trivia_answers force row level security;
revoke all on horsegpt.trivia_answers from public, anon, authenticated;
grant select on horsegpt.trivia_answers to authenticated;
grant all on horsegpt.trivia_answers to service_role;
create policy trivia_answers_own on horsegpt.trivia_answers for select to authenticated using (member_id = (select auth.uid()) or horsegpt.is_admin());

create function horsegpt.answer_trivia(p_question uuid, p_choice int) returns table (correct boolean, answer_index int, source_ref text)
  language plpgsql security definer set search_path = '' as $$
declare q horsegpt.trivia_questions%rowtype;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to play' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_trivia') then raise exception 'HG_OFF: trivia is paused' using errcode = '22023'; end if;
  select * into q from horsegpt.trivia_questions where id = p_question and asked_on <= current_date;
  if not found then raise exception 'HG_NOT_FOUND: no such question' using errcode = '22023'; end if;
  insert into horsegpt.trivia_answers (question_id, choice, correct, points)
  values (p_question, p_choice, p_choice = q.answer_index, case when p_choice = q.answer_index then 1 else 0 end)
  on conflict (question_id, member_id) do nothing;
  return query select a.correct, q.answer_index, q.source_ref from horsegpt.trivia_answers a
   where a.question_id = p_question and a.member_id = (select auth.uid());
end $$;
alter function horsegpt.answer_trivia(uuid, int) owner to postgres;
revoke all on function horsegpt.answer_trivia(uuid, int) from public, anon;
grant execute on function horsegpt.answer_trivia(uuid, int) to authenticated, service_role;

-- Fans' leaderboard: points from picks and trivia (members who keep their picks public or members-only).
create function horsegpt.fan_leaderboard(p_limit int) returns table (member_id uuid, points bigint)
  language sql stable security definer set search_path = '' as $$
  select x.member_id, sum(x.points)::bigint from (
    select e.member_id, e.points from horsegpt.fan_pick_entries e where e.audience in ('public', 'members')
    union all
    select t.member_id, t.points from horsegpt.trivia_answers t) x
  where horsegpt.account_active(x.member_id)
  group by x.member_id order by 2 desc limit least(greatest(coalesce(p_limit, 50), 1), 500);
$$;
alter function horsegpt.fan_leaderboard(int) owner to postgres;
revoke all on function horsegpt.fan_leaderboard(int) from public;
grant execute on function horsegpt.fan_leaderboard(int) to anon, authenticated, service_role;

-- Built-in check (BET-1): no StatBook game table has a money column.
do $$
begin
  if exists (select 1 from information_schema.columns c where c.table_schema = 'horsegpt'
              and c.table_name in ('fan_picks', 'fan_pick_entries', 'fan_votes', 'trivia_questions', 'trivia_answers', 'result_challenges', 'challenge_members')
              and (c.column_name like '%money%' or c.column_name like '%cents%' or c.column_name like '%stake%' or c.column_name like '%wager%')) then
    raise exception 'BET-1: a game table has a money column';
  end if;
end $$;

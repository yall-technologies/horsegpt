-- Runs a rider added: other members can say right or wrong, the show can check them, and a checked run that changes is unchecked again.
-- Challenges between friends or a barn, for points only: who joined, with which horse or rider, and how many points a run, a check and a win give.
-- Undo: supabase/undo/UNDO_20261225120400_horsegpt_results_added_challenges.sql
insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('challenge_points_run', '1'::jsonb, false, false, 'Points a run gives in a new challenge. Challenges already started keep theirs.', 'integer', 0, 100, null, false, 'Challenge points for a run', 'Results', 'points'),
  ('challenge_points_check', '3'::jsonb, false, false, 'Points a run that got a check gives on top in a new challenge.', 'integer', 0, 100, null, false, 'Challenge points for a check', 'Results', 'points'),
  ('challenge_points_win', '5'::jsonb, false, false, 'Points a first place gives on top in a new challenge.', 'integer', 0, 100, null, false, 'Challenge points for a win', 'Results', 'points'),
  ('challenges_max', '10'::jsonb, false, false, 'How many challenges that have not ended one member can have started.', 'integer', 1, 200, null, false, 'Open challenges per member', 'Results', 'challenges'),
  ('challenge_people_max', '30'::jsonb, false, false, 'How many members can join one challenge.', 'integer', 2, 200, null, false, 'Members in a challenge', 'Results', 'members'),
  ('challenge_days_max', '366'::jsonb, false, false, 'The longest a challenge can run.', 'integer', 1, 1000, null, false, 'Longest challenge', 'Results', 'days')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'results-standings', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('challenge_points_run', 'challenge_points_check', 'challenge_points_win', 'challenges_max', 'challenge_people_max', 'challenge_days_max')
on conflict (key) do nothing;
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_challenges', true, false, 'Challenges between friends or a barn, scored from real results. Points only: no money and no prize.')
on conflict (key) do nothing;

-- What one added run says, as one fingerprint. When its facts change the key changes, so marks on the old facts no longer count.
create or replace function horsegpt.app_run_key(r horsegpt.app_runs)
returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(concat_ws('|', 'app_run', r.id, r.event_name, r.discipline, r.class_name, r.division, extract(epoch from r.run_on), r.horse_name, r.rider_name,
    r.time_text, r.time_seconds, r.score, r.points, r.place, r.money_cents), 'UTF8')), 'hex');
$$;

-- A run its rider ties to another horse, rider or show is another claim too, even under the same words. A horse or show that was deleted clears its own tie
-- from inside a trigger, and that alone changes nothing the show said.
create or replace function horsegpt.app_run_recheck()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.verification = old.verification and old.verification in ('verified', 'pending') and (horsegpt.app_run_key(new) <> horsegpt.app_run_key(old)
     or (pg_catalog.pg_trigger_depth() = 1 and (new.animal_id, new.rider_profile_id, new.event_id) is distinct from (old.animal_id, old.rider_profile_id, old.event_id))) then
    new.verification := 'unverified'; new.verified_by := null; new.verified_at := null;
  end if;
  return new;
end $$;
create trigger app_runs_recheck before update on horsegpt.app_runs for each row execute function horsegpt.app_run_recheck();

-- Right or wrong on a run somebody else added. Row access decides which runs a member can see; your own never counts.
create or replace function horsegpt.app_run_say(p_run uuid, p_says text)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_key text;
begin
  select horsegpt.app_run_key(r) into v_key from horsegpt.app_runs r where r.id = p_run and r.owner_id <> (select auth.uid());
  if v_key is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  perform horsegpt.result_vote_save(v_key, p_says);
end $$;

create or replace function horsegpt.app_run_checks(p_runs uuid[])
returns table (run_id uuid, said_right bigint, said_wrong bigint, mine text, for_me boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, count(*) filter (where v.says = 'right'), count(*) filter (where v.says = 'wrong'), max(v.says) filter (where v.user_id = (select auth.uid())),
         r.verification = 'pending' and r.event_id is not null and r.owner_id <> (select auth.uid()) and horsegpt.can_run_event(r.event_id)
    from horsegpt.app_runs r left join horsegpt.result_votes v on v.run_key = horsegpt.app_run_key(r) and v.user_id <> r.owner_id
   where horsegpt.is_member() and r.id = any (p_runs) group by r.id;
$$;

create table if not exists horsegpt.result_challenges (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  points_run smallint not null check (points_run >= 0),
  points_check smallint not null check (points_check >= 0),
  points_win smallint not null check (points_win >= 0),
  code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now()
);
create index if not exists result_challenges_owner_idx on horsegpt.result_challenges (owner_id);
create table if not exists horsegpt.result_challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references horsegpt.result_challenges (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('horse', 'rider')),
  src text not null check (src in ('equine', 'barrel', 'prca')),
  ref text not null check (char_length(ref) between 1 and 120),
  name text not null check (char_length(name) between 1 and 120),
  joined_at timestamptz not null default now(),
  left_at timestamptz, -- who left after the start keeps their pick here, so coming back brings the same one
  unique (challenge_id, user_id)
);
create index if not exists result_challenge_entries_user_idx on horsegpt.result_challenge_entries (user_id);
alter table horsegpt.result_challenges enable row level security;
alter table horsegpt.result_challenges force row level security;
alter table horsegpt.result_challenge_entries enable row level security;
alter table horsegpt.result_challenge_entries force row level security;
comment on table horsegpt.result_challenges is 'A challenge between friends or a barn for points only. Its points are kept as they were when it started.';
comment on table horsegpt.result_challenge_entries is 'Who joined a challenge, and the horse or rider whose published results score for them.';

create or replace function horsegpt.in_challenge(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from horsegpt.result_challenges c where c.id = p_id and c.owner_id = (select auth.uid()))
      or exists (select 1 from horsegpt.result_challenge_entries e where e.challenge_id = p_id and e.left_at is null and e.user_id = (select auth.uid()));
$$;
create policy result_challenges_mine on horsegpt.result_challenges for select to authenticated using (horsegpt.in_challenge(id));
create policy result_challenge_entries_mine on horsegpt.result_challenge_entries for select to authenticated using (left_at is null and horsegpt.in_challenge(challenge_id));

create or replace function horsegpt.result_challenge_start(p_name text, p_from date, p_to date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_to < p_from or p_to - p_from >= horsegpt.setting_int('challenge_days_max') then raise exception 'HG_BAD_DATES: % days at most', horsegpt.setting_int('challenge_days_max') using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('result_challenges:' || v_me::text, 0));
  if (select count(*) from horsegpt.result_challenges c where c.owner_id = v_me and c.ends_on >= current_date) >= horsegpt.setting_int('challenges_max') then
    raise exception 'HG_RATE_LIMIT: % at most', horsegpt.setting_int('challenges_max') using errcode = '54000';
  end if;
  insert into horsegpt.result_challenges (owner_id, name, starts_on, ends_on, points_run, points_check, points_win)
  values (v_me, btrim(p_name), p_from, p_to, horsegpt.setting_int('challenge_points_run'), horsegpt.setting_int('challenge_points_check'), horsegpt.setting_int('challenge_points_win'))
  returning id into v_id;
  return v_id;
end $$;

-- What somebody with the link sees before joining: its name, dates and points, and never who is in it. Once it has started, a member who picked also gets their own pick back.
create or replace function horsegpt.result_challenge_peek(p_code text)
returns table (id uuid, name text, starts_on date, ends_on date, points_run smallint, points_check smallint, points_win smallint, people bigint, joined boolean, held_kind text, held_src text, held_ref text, held_name text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.starts_on, c.ends_on, c.points_run, c.points_check, c.points_win, count(e.id) filter (where e.left_at is null),
         coalesce(bool_or(e.user_id = (select auth.uid()) and e.left_at is null), false), max(h.kind), max(h.src), max(h.ref), max(h.name)
    from horsegpt.result_challenges c left join horsegpt.result_challenge_entries e on e.challenge_id = c.id
    left join horsegpt.result_challenge_entries h on h.id = e.id and h.user_id = (select auth.uid()) and c.starts_on <= current_date
   where horsegpt.is_member() and c.code = p_code group by c.id;
$$;

-- A pick can change until the first day and is held from then on, also for someone who left and comes back.
create or replace function horsegpt.result_challenge_join(p_code text, p_kind text, p_src text, p_ref text, p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select auth.uid()); v_id uuid; v_held boolean;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  select c.id, c.starts_on <= current_date into v_id, v_held from horsegpt.result_challenges c where c.code = p_code and c.ends_on >= current_date for update;
  if v_id is null then raise exception 'HG_NOT_FOUND' using errcode = '22023'; end if;
  if v_held and exists (select 1 from horsegpt.result_challenge_entries e where e.challenge_id = v_id and e.user_id = v_me and (e.kind, e.src, e.ref) is distinct from (p_kind, p_src, p_ref)) then
    raise exception 'HG_HELD' using errcode = '22023';
  end if;
  if (select count(*) from horsegpt.result_challenge_entries e where e.challenge_id = v_id and e.left_at is null and e.user_id <> v_me) >= horsegpt.setting_int('challenge_people_max') then
    raise exception 'HG_FULL' using errcode = '54000';
  end if;
  insert into horsegpt.result_challenge_entries (challenge_id, user_id, kind, src, ref, name) values (v_id, v_me, p_kind, p_src, p_ref, left(p_name, 120))
  on conflict (challenge_id, user_id) do update set kind = excluded.kind, src = excluded.src, ref = excluded.ref, name = excluded.name, left_at = null;
  return v_id;
end $$;

-- The one who started it ends it for everyone; anybody else leaves. After the start their pick is kept, unseen by the others.
create or replace function horsegpt.result_challenge_leave(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt.result_challenges c where c.id = p_id and c.owner_id = (select auth.uid());
  if found then return; end if;
  delete from horsegpt.result_challenge_entries e using horsegpt.result_challenges c where c.id = p_id and c.starts_on > current_date and e.challenge_id = c.id and e.user_id = (select auth.uid());
  update horsegpt.result_challenge_entries e set left_at = now() where e.challenge_id = p_id and e.user_id = (select auth.uid()) and e.left_at is null;
end $$;

revoke all on horsegpt.result_challenges, horsegpt.result_challenge_entries from public, anon, authenticated;
grant select on horsegpt.result_challenges, horsegpt.result_challenge_entries to authenticated;
grant select, insert, update, delete on horsegpt.result_challenges, horsegpt.result_challenge_entries to service_role;
revoke all on function horsegpt.app_run_key(horsegpt.app_runs), horsegpt.app_run_recheck(), horsegpt.app_run_say(uuid, text), horsegpt.app_run_checks(uuid[]), horsegpt.in_challenge(uuid),
  horsegpt.result_challenge_start(text, date, date), horsegpt.result_challenge_peek(text), horsegpt.result_challenge_join(text, text, text, text, text), horsegpt.result_challenge_leave(uuid) from public, anon, authenticated;
grant execute on function horsegpt.app_run_key(horsegpt.app_runs), horsegpt.app_run_say(uuid, text), horsegpt.app_run_checks(uuid[]), horsegpt.in_challenge(uuid),
  horsegpt.result_challenge_start(text, date, date), horsegpt.result_challenge_peek(text), horsegpt.result_challenge_join(text, text, text, text, text), horsegpt.result_challenge_leave(uuid) to authenticated;
grant execute on function horsegpt.app_run_key(horsegpt.app_runs) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values
  ('result_challenges', 'id', '{id}', 'entry_run_result', 'result_challenge', null, 'name', 'owner_id', 'belongs_to', true, true, 'A challenge for points, made a node when first looked up'),
  ('result_challenge_entries', 'id', '{id}', 'entry_run_result', 'result_challenge_entry', null, null, 'user_id', 'belongs_to', true, true, 'Who joined a challenge, made a node when first looked up')
on conflict (home_table) do nothing;
create trigger result_challenges_node after delete on horsegpt.result_challenges for each row execute function core.sync_node_trigger();
create trigger result_challenge_entries_node after delete on horsegpt.result_challenge_entries for each row execute function core.sync_node_trigger();

-- StatBook follows, standings depth and run detail: Phase 3 Track C, change files RS-C12 (follows and alert rows),
-- RS-C13 (standings boards and snapshots), RS-C14 (scorecards), RS-C15 (run video and splits), RS-C19 (season goals)
-- and RS-C21 (daily brief and catch-up). From the Section 13 audit against results and sports apps (Kinnon, Dec 19:
-- every missing piece is Day 1). Public by default with the member's own setting, except money goals and briefs.
-- Additive: new tables, views and functions only. Undo: undo/UNDO_20261219073300_horsegpt_statbook_follows_boards.sql.
-- Touches only horsegpt (reads horsegpt_lockbox guardian links for the parent copy of alerts).

-- 1. Follows (RS-C12): a star on a horse, rider, sire, dam, owner, event, arena, board or association, with the alert
--    kinds the member wants and hold-until-watched. A linked parent reads a child's follows.
create table horsegpt.result_follows (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid(),
  target_kind text not null check (target_kind in ('horse', 'rider', 'sire', 'dam', 'owner', 'event', 'arena', 'board', 'association')),
  target_ref text not null check (char_length(target_ref) between 1 and 200),
  target_label text not null check (char_length(btrim(target_label)) between 1 and 160),
  alert_kinds text[] not null default '{}' check (cardinality(alert_kinds) <= 20),
  hold_until_watched boolean not null default false,
  audience text not null default horsegpt.result_audience_default('follows') check (audience in ('public', 'members', 'team', 'owner')),
  created_at timestamptz not null default now(),
  unique (member_id, target_kind, target_ref)
);
create index result_follows_target on horsegpt.result_follows (target_kind, target_ref);
alter table horsegpt.result_follows owner to postgres;
alter table horsegpt.result_follows enable row level security;
alter table horsegpt.result_follows force row level security;
revoke all on horsegpt.result_follows from public, anon, authenticated;
grant select on horsegpt.result_follows to anon, authenticated;
grant all on horsegpt.result_follows to service_role;
create policy result_follows_read on horsegpt.result_follows for select to authenticated using (
  member_id = (select auth.uid()) or horsegpt.is_admin() or horsegpt.results_parent_of(member_id)
  or (audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id)));
create policy result_follows_public on horsegpt.result_follows for select to anon
  using (audience = 'public' and horsegpt.results_switch_on('visitors_results') and horsegpt.results_owner_active(member_id));

create function horsegpt.follow_target(p_kind text, p_ref text, p_label text, p_alerts text[], p_hold boolean, p_audience text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_max jsonb; v_have int;
begin
  if not horsegpt.is_member() then raise exception 'Sign in to follow' using errcode = '42501'; end if;
  if not horsegpt.results_switch_on('results_follows') then raise exception 'HG_OFF: follows are paused' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_alerts, '{}')) k
             where not exists (select 1 from horsegpt.results_lists l where l.list_key = 'alert_kinds' and l.item_key = k and l.enabled)) then
    raise exception 'HG_BAD_VALUE: unknown alert kind' using errcode = '22023';
  end if;
  select s.value into v_max from horsegpt.system_settings s where s.key = 'results_follows_max';
  if v_max is not null and jsonb_typeof(v_max) = 'number' then
    select count(*) into v_have from horsegpt.result_follows where member_id = (select auth.uid());
    if v_have >= (v_max #>> '{}')::int and not exists (select 1 from horsegpt.result_follows
         where member_id = (select auth.uid()) and target_kind = p_kind and target_ref = p_ref) then
      raise exception 'HG_LIMIT: you follow the most this allows' using errcode = '22023';
    end if;
  end if;
  insert into horsegpt.result_follows (target_kind, target_ref, target_label, alert_kinds, hold_until_watched, audience)
  values (p_kind, left(p_ref, 200), left(btrim(p_label), 160), coalesce(p_alerts, '{}'), coalesce(p_hold, false),
          coalesce(p_audience, horsegpt.result_audience_default('follows')))
  on conflict (member_id, target_kind, target_ref) do update
    set target_label = excluded.target_label, alert_kinds = excluded.alert_kinds, hold_until_watched = excluded.hold_until_watched,
        audience = coalesce(p_audience, horsegpt.result_follows.audience)
  returning id into v_id;
  return v_id;
end $$;
alter function horsegpt.follow_target(text, text, text, text[], boolean, text) owner to postgres;
revoke all on function horsegpt.follow_target(text, text, text, text[], boolean, text) from public, anon;
grant execute on function horsegpt.follow_target(text, text, text, text[], boolean, text) to authenticated, service_role;

create function horsegpt.unfollow_target(p_kind text, p_ref text) returns void
  language sql security definer set search_path = '' as $$
  delete from horsegpt.result_follows where member_id = (select auth.uid()) and target_kind = p_kind and target_ref = p_ref;
$$;
alter function horsegpt.unfollow_target(text, text) owner to postgres;
revoke all on function horsegpt.unfollow_target(text, text) from public, anon;
grant execute on function horsegpt.unfollow_target(text, text) to authenticated, service_role;

-- Who gets an alert of one kind about one target: followers who chose that kind, plus each one's linked parent
-- (parent copy). Server only; the alert kind's own switch (results_alert_<kind>) is checked by the sender.
create function horsegpt.alert_targets(p_kind text, p_ref text, p_alert text)
returns table (member_id uuid, for_member uuid, hold_until_watched boolean)
  language sql stable security definer set search_path = '' as $$
  with f as (
    select r.member_id, r.hold_until_watched from horsegpt.result_follows r
     where r.target_kind = p_kind and r.target_ref = p_ref and p_alert = any (r.alert_kinds)
       and horsegpt.results_switch_on('results_alerts') and horsegpt.account_active(r.member_id))
  select f.member_id, f.member_id, f.hold_until_watched from f
  union
  select gl.user_id, f.member_id, f.hold_until_watched from f
    join horsegpt_lockbox.links ml on ml.user_id = f.member_id
    join horsegpt_lockbox.guardian_links g on g.minor_link = ml.link_id and g.approved_at is not null and g.ended_at is null
    join horsegpt_lockbox.links gl on gl.link_id = g.guardian_link;
$$;
alter function horsegpt.alert_targets(text, text, text) owner to postgres;
revoke all on function horsegpt.alert_targets(text, text, text) from public, anon, authenticated;
grant execute on function horsegpt.alert_targets(text, text, text) to service_role;

create table horsegpt.result_alert_log (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  target_kind text not null check (char_length(target_kind) <= 20),
  target_ref text not null check (char_length(target_ref) <= 200),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  about_ref text not null check (char_length(about_ref) <= 200),
  sent_at timestamptz not null default now(),
  opened_at timestamptz,
  unique (member_id, target_kind, target_ref, kind, about_ref)
);
alter table horsegpt.result_alert_log owner to postgres;
alter table horsegpt.result_alert_log enable row level security;
alter table horsegpt.result_alert_log force row level security;
revoke all on horsegpt.result_alert_log from public, anon, authenticated;
grant select on horsegpt.result_alert_log to authenticated;
grant all on horsegpt.result_alert_log to service_role;
create policy result_alert_log_own on horsegpt.result_alert_log for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

create function horsegpt.result_alert_opened(p_id uuid) returns void
  language sql security definer set search_path = '' as $$
  update horsegpt.result_alert_log set opened_at = coalesce(opened_at, now()) where id = p_id and member_id = (select auth.uid());
$$;
alter function horsegpt.result_alert_opened(uuid) owner to postgres;
revoke all on function horsegpt.result_alert_opened(uuid) from public, anon;
grant execute on function horsegpt.result_alert_opened(uuid) to authenticated, service_role;

-- Each alert kind has its own switch (results_alert_<kind>), on at the start.
insert into horsegpt.feature_flags (key, enabled, touches_money, description) values
  ('results_alert_results_up', true, false, 'Alert: results posted. Off: not sent.'),
  ('results_alert_placed', true, false, 'Alert: placed or won a check. Off: not sent.'),
  ('results_alert_class_approaching', true, false, 'Alert: class coming up. Off: not sent.'),
  ('results_alert_standings_moved', true, false, 'Alert: standings moved. Off: not sent.'),
  ('results_alert_crossed_line', true, false, 'Alert: crossed the qualifying line. Off: not sent.'),
  ('results_alert_record_set', true, false, 'Alert: arena record set. Off: not sent.'),
  ('results_alert_offspring_placed', true, false, 'Alert: offspring placed. Off: not sent.'),
  ('results_alert_live_now', true, false, 'Alert: running now. Off: not sent.');

-- 2. Standings boards and snapshots (RS-C13): every board kind as data, with its season rule, qualification count and
--    cut label; snapshots give movement arrows, rank history and the past seasons archive.
create table horsegpt.standings_boards (
  id text primary key check (id ~ '^[a-z0-9_]{2,60}$'),
  association text not null check (char_length(association) between 2 and 40),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  title text not null check (char_length(title) between 2 and 120),
  board_group text not null check (board_group ~ '^[a-z_]{2,40}$'),
  season_rule text check (season_rule is null or char_length(season_rule) <= 300),
  qualify_count int check (qualify_count is null or qualify_count between 1 and 1000),
  cut_label text check (cut_label is null or char_length(cut_label) <= 60),
  official_url text check (official_url is null or official_url ~ '^https://[^ ]+$'),
  sort int not null default 0,
  enabled boolean not null default true,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
alter table horsegpt.standings_boards owner to postgres;
alter table horsegpt.standings_boards enable row level security;
alter table horsegpt.standings_boards force row level security;
revoke all on horsegpt.standings_boards from public, anon, authenticated;
grant select on horsegpt.standings_boards to anon, authenticated;
grant all on horsegpt.standings_boards to service_role;
create policy standings_boards_read on horsegpt.standings_boards for select to authenticated using (true);
create policy standings_boards_public on horsegpt.standings_boards for select to anon using (horsegpt.results_switch_on('visitors_results'));
insert into horsegpt.standings_boards (id, association, kind, title, board_group, season_rule, qualify_count, cut_label, official_url, sort) values
  ('wpra_barrels', 'WPRA', 'world', 'WPRA barrel racing', 'rodeo', 'Oct 1 to Sep 30; the NFR counts to the season it ends', 15, 'NFR line', 'https://wpra.com/standings-pro-rodeo', 10),
  ('barrel_horses', 'All barrel sources', 'of_the_year', 'Barrel horses', 'barrel_racing', 'Oct 1 to Sep 30; a run listed by two sources counts once', null, null, null, 20),
  ('prca_aa', 'PRCA', 'world', 'PRCA all-around', 'rodeo', 'PRCA season as published', null, null, null, 30),
  ('prca_bb', 'PRCA', 'world', 'PRCA bareback riding', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 31),
  ('prca_br', 'PRCA', 'world', 'PRCA bull riding', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 32),
  ('prca_gb', 'PRCA', 'world', 'PRCA barrel racing', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 33),
  ('prca_lb', 'PRCA', 'world', 'PRCA breakaway roping', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 34),
  ('prca_sb', 'PRCA', 'world', 'PRCA saddle bronc riding', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 35),
  ('prca_sr', 'PRCA', 'world', 'PRCA steer roping', 'rodeo', 'PRCA season as published', 15, 'NFSR line', null, 36),
  ('prca_sw', 'PRCA', 'world', 'PRCA steer wrestling', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 37),
  ('prca_td', 'PRCA', 'world', 'PRCA tie-down roping', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 38),
  ('prca_tr', 'PRCA', 'world', 'PRCA team roping', 'rodeo', 'PRCA season as published', 15, 'NFR line', null, 39);

create function horsegpt.admin_save_standings_board(p_board jsonb, p_reason text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_id text := p_board ->> 'id';
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can change boards' using errcode = '42501'; end if;
  if char_length(coalesce(btrim(p_reason), '')) < 5 then raise exception 'HG_REASON: write a reason' using errcode = '22023'; end if;
  select to_jsonb(b) into v_before from horsegpt.standings_boards b where b.id = v_id for update;
  insert into horsegpt.standings_boards as b (id, association, kind, title, board_group, season_rule, qualify_count, cut_label, official_url, sort, enabled, updated_by)
  values (v_id, p_board ->> 'association', p_board ->> 'kind', p_board ->> 'title', p_board ->> 'board_group', p_board ->> 'season_rule',
          (p_board ->> 'qualify_count')::int, p_board ->> 'cut_label', p_board ->> 'official_url', coalesce((p_board ->> 'sort')::int, 0),
          coalesce((p_board ->> 'enabled')::boolean, true), (select auth.uid()))
  on conflict (id) do update set association = excluded.association, kind = excluded.kind, title = excluded.title,
    board_group = excluded.board_group, season_rule = excluded.season_rule, qualify_count = excluded.qualify_count,
    cut_label = excluded.cut_label, official_url = excluded.official_url, sort = excluded.sort, enabled = excluded.enabled,
    updated_by = excluded.updated_by, updated_at = now();
  perform horsegpt.audit_write('results.board', 'standings_board', v_id, v_before,
    (select to_jsonb(b) from horsegpt.standings_boards b where b.id = v_id), p_reason);
end $$;
alter function horsegpt.admin_save_standings_board(jsonb, text) owner to postgres;
revoke all on function horsegpt.admin_save_standings_board(jsonb, text) from public, anon;
grant execute on function horsegpt.admin_save_standings_board(jsonb, text) to authenticated, service_role;

create table horsegpt.standings_snapshots (
  board_id text not null references horsegpt.standings_boards (id) on delete cascade,
  season int not null check (season between 1900 and 2200),
  taken_at timestamptz not null,
  rank int not null check (rank between 1 and 100000),
  name text not null check (char_length(name) between 1 and 160),
  ref text check (ref is null or char_length(ref) <= 200),
  total numeric(14, 2),
  results int,
  official boolean not null default false,
  primary key (board_id, season, taken_at, rank)
);
create index standings_snapshots_ref on horsegpt.standings_snapshots (board_id, season, ref, taken_at);
alter table horsegpt.standings_snapshots owner to postgres;
alter table horsegpt.standings_snapshots enable row level security;
alter table horsegpt.standings_snapshots force row level security;
revoke all on horsegpt.standings_snapshots from public, anon, authenticated;
grant select on horsegpt.standings_snapshots to anon, authenticated;
grant all on horsegpt.standings_snapshots to service_role;
create policy standings_snapshots_read on horsegpt.standings_snapshots for select to authenticated using (true);
create policy standings_snapshots_public on horsegpt.standings_snapshots for select to anon using (horsegpt.results_switch_on('visitors_results'));

-- Stores one snapshot of a board (rows read from the published results database by the server). Server only. A
-- snapshot taken within the Admin interval (results_snapshot_hours) of the last one is skipped.
create function horsegpt.snapshot_standings(p_board text, p_season int, p_rows jsonb) returns int
  language plpgsql security definer set search_path = '' as $$
declare v_last timestamptz; v_n int;
begin
  if jsonb_typeof(p_rows) <> 'array' then raise exception 'HG_BAD_VALUE: rows must be a list' using errcode = '22023'; end if;
  select max(taken_at) into v_last from horsegpt.standings_snapshots where board_id = p_board and season = p_season;
  if v_last is not null and v_last > now() - make_interval(hours => horsegpt.results_setting_int('results_snapshot_hours')) then
    return 0;
  end if;
  insert into horsegpt.standings_snapshots (board_id, season, taken_at, rank, name, ref, total, results, official)
  select p_board, p_season, now(), (x ->> 'rank')::int, left(x ->> 'name', 160), left(x ->> 'ref', 200),
         (x ->> 'total')::numeric, (x ->> 'results')::int, coalesce((x ->> 'official')::boolean, false)
    from jsonb_array_elements(p_rows) x
   where (x ->> 'rank') is not null;
  get diagnostics v_n = row_count;
  return v_n;
end $$;
alter function horsegpt.snapshot_standings(text, int, jsonb) owner to postgres;
revoke all on function horsegpt.snapshot_standings(text, int, jsonb) from public, anon, authenticated;
grant execute on function horsegpt.snapshot_standings(text, int, jsonb) to service_role;

-- 3. Scorecards (RS-C14): each judge's total, maneuver or obstacle scores, penalties and phase where the source
--    publishes them. A scorecard of a member's run follows that run's read rule; a published one is public.
create table horsegpt.run_scores (
  id uuid primary key default gen_random_uuid(),
  run_kind text not null check (run_kind in ('app_run', 'result', 'published')),
  run_ref text not null check (char_length(run_ref) between 1 and 200),
  judge_no int check (judge_no is null or judge_no between 1 and 20),
  judge_ref text check (judge_ref is null or char_length(judge_ref) <= 200),
  judge_name text check (judge_name is null or char_length(judge_name) <= 120),
  total numeric(8, 3),
  parts jsonb not null default '[]'::jsonb check (jsonb_typeof(parts) = 'array'),
  penalties numeric(8, 3),
  phase text check (phase is null or char_length(phase) <= 60),
  source_url text check (source_url is null or source_url ~ '^https://[^ ]+$'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index run_scores_run on horsegpt.run_scores (run_kind, run_ref);
create index run_scores_judge on horsegpt.run_scores (judge_ref);
alter table horsegpt.run_scores owner to postgres;
alter table horsegpt.run_scores enable row level security;
alter table horsegpt.run_scores force row level security;
revoke all on horsegpt.run_scores from public, anon, authenticated;
grant select on horsegpt.run_scores to anon, authenticated;
grant all on horsegpt.run_scores to service_role;
create policy run_scores_read on horsegpt.run_scores for select to authenticated using (
  run_kind = 'published'
  or (run_kind = 'app_run' and exists (select 1 from horsegpt.app_runs r where r.id::text = run_ref))
  or (run_kind = 'result' and exists (select 1 from horsegpt.results r where r.id::text = run_ref)));
create policy run_scores_public on horsegpt.run_scores for select to anon using (horsegpt.results_switch_on('visitors_results') and (
  run_kind = 'published' or (run_kind = 'app_run' and exists (select 1 from horsegpt.app_runs r where r.id::text = run_ref))));

-- 4. Run video and splits (RS-C15): an upload through Uploads' door, a producer replay link, or split times from a timer
--    file. Visibility is the uploader's own setting (Admin default run_media starts Public).
create table horsegpt.run_media (
  id uuid primary key default gen_random_uuid(),
  run_kind text not null check (run_kind in ('app_run', 'result', 'published')),
  run_ref text not null check (char_length(run_ref) between 1 and 200),
  kind text not null check (kind in ('video', 'replay_link', 'splits')),
  upload_id uuid,
  url text check (url is null or (char_length(url) between 12 and 608 and url ~ '^https://[^ ]+$')),
  splits jsonb check (splits is null or jsonb_typeof(splits) = 'array'),
  member_id uuid not null default auth.uid(),
  audience text not null default horsegpt.result_audience_default('run_media') check (audience in ('public', 'members', 'team', 'owner')),
  created_at timestamptz not null default now(),
  check (kind <> 'video' or upload_id is not null),
  check (kind <> 'replay_link' or url is not null),
  check (kind <> 'splits' or splits is not null)
);
create index run_media_run on horsegpt.run_media (run_kind, run_ref);
alter table horsegpt.run_media owner to postgres;
alter table horsegpt.run_media enable row level security;
alter table horsegpt.run_media force row level security;
revoke all on horsegpt.run_media from public, anon, authenticated;
grant select, insert, delete on horsegpt.run_media to authenticated;
grant select on horsegpt.run_media to anon;
grant all on horsegpt.run_media to service_role;
create policy run_media_own on horsegpt.run_media for all to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and horsegpt.is_member()
    and horsegpt.results_switch_on('results_run_media'));
create policy run_media_read on horsegpt.run_media for select to authenticated
  using (horsegpt.is_admin() or (audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id)));
create policy run_media_public on horsegpt.run_media for select to anon
  using (audience = 'public' and horsegpt.results_switch_on('visitors_results') and horsegpt.results_owner_active(member_id));

-- 5. Season goals (RS-C19): money goals start Only me (like fees); other goals start Public.
create table horsegpt.season_goals (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null default auth.uid(),
  season int not null check (season between 2000 and 2200),
  kind text not null check (kind in ('money', 'checks', 'runs', 'qualify', 'time', 'points', 'other')),
  label text not null check (char_length(btrim(label)) between 2 and 120),
  target numeric(14, 3) check (target is null or target >= 0),
  animal_id uuid references horsegpt.animals (id) on delete set null,
  board_id text references horsegpt.standings_boards (id) on delete set null,
  audience text not null default horsegpt.result_audience_default('goals_other') check (audience in ('public', 'members', 'team', 'owner')),
  client_uuid uuid unique,
  created_at timestamptz not null default now()
);
alter table horsegpt.season_goals owner to postgres;
alter table horsegpt.season_goals enable row level security;
alter table horsegpt.season_goals force row level security;
revoke all on horsegpt.season_goals from public, anon, authenticated;
grant select, insert, update, delete on horsegpt.season_goals to authenticated;
grant select on horsegpt.season_goals to anon;
grant all on horsegpt.season_goals to service_role;
create policy season_goals_own on horsegpt.season_goals for all to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and horsegpt.is_member());
create policy season_goals_read on horsegpt.season_goals for select to authenticated
  using (horsegpt.results_parent_of(member_id) or (audience in ('public', 'members') and horsegpt.is_member() and not horsegpt.blocked_by_me(member_id)));
create policy season_goals_public on horsegpt.season_goals for select to anon
  using (audience = 'public' and horsegpt.results_switch_on('visitors_results') and horsegpt.results_owner_active(member_id));

create function horsegpt.season_goals_money_default() returns trigger
  language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'money' and new.audience = horsegpt.result_audience_default('goals_other') then
    new.audience := horsegpt.result_audience_default('goals_money');
  end if;
  return new;
end $$;
alter function horsegpt.season_goals_money_default() owner to postgres;
revoke all on function horsegpt.season_goals_money_default() from public, anon, authenticated;
create trigger season_goals_money_default before insert on horsegpt.season_goals
  for each row execute function horsegpt.season_goals_money_default();

-- 6. Daily brief and catch-up (RS-C21): the member's own feed, with a source on every number. Written by the server
--    through the one AI connector; only the member (and an admin) reads it.
create table horsegpt.result_briefs (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null,
  kind text not null check (kind in ('daily', 'catch_up', 'recap')),
  for_date date not null,
  body text not null check (char_length(body) between 1 and 8000),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  created_at timestamptz not null default now(),
  unique (member_id, kind, for_date)
);
alter table horsegpt.result_briefs owner to postgres;
alter table horsegpt.result_briefs enable row level security;
alter table horsegpt.result_briefs force row level security;
revoke all on horsegpt.result_briefs from public, anon, authenticated;
grant select on horsegpt.result_briefs to authenticated;
grant all on horsegpt.result_briefs to service_role;
create policy result_briefs_own on horsegpt.result_briefs for select to authenticated
  using (member_id = (select auth.uid()) or horsegpt.is_admin());

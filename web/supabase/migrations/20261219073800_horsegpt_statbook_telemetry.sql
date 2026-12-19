-- StatBook telemetry and health card: Phase 3 Track C, W28 (spec Section 10, D11, D12). Measures are rows
-- (telemetry_measures), daily numbers go to telemetry_daily (shared: core takes ownership at the join-up), screens add
-- to "tracked" measures through telemetry_track, and results_telemetry_roll counts the "counted" measures from the
-- app's own tables once per cron run. results_health_card is the Admin Studio card. Stop-ship alerts go to admins.
-- No member ids are kept in telemetry_daily; result_open_days keeps only (member, day) for the return measure.
-- Additive: three tables, five functions, three settings. Undo: undo/UNDO_20261219073800_horsegpt_statbook_telemetry.sql.
-- Touches only horsegpt.

create table if not exists horsegpt.telemetry_measures (
  app text not null check (app ~ '^[a-z][a-z0-9-]{1,40}$'),
  measure text not null check (measure ~ '^[a-z][a-z0-9_]{1,40}$'),
  label text not null check (char_length(btrim(label)) between 2 and 120),
  unit text not null check (unit ~ '^[a-z]{1,20}$'),
  how text not null check (how in ('tracked', 'counted')),
  mode text not null default 'add' check (mode in ('add', 'set')),
  sort smallint not null default 0,
  primary key (app, measure)
);
alter table horsegpt.telemetry_measures owner to postgres;
alter table horsegpt.telemetry_measures enable row level security;
create policy telemetry_measures_admin_read on horsegpt.telemetry_measures for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.telemetry_measures to authenticated;

create table if not exists horsegpt.telemetry_daily (
  day date not null,
  app text not null,
  measure text not null,
  dim text not null default '' check (dim ~ '^[a-z0-9_:.-]{0,60}$'),
  total numeric not null default 0,
  n bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, app, measure, dim),
  foreign key (app, measure) references horsegpt.telemetry_measures (app, measure) on delete cascade
);
alter table horsegpt.telemetry_daily owner to postgres;
alter table horsegpt.telemetry_daily enable row level security;
create policy telemetry_daily_admin_read on horsegpt.telemetry_daily for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.telemetry_daily to authenticated;

create table if not exists horsegpt.result_open_days (
  member_id uuid not null,
  day date not null,
  primary key (member_id, day)
);
alter table horsegpt.result_open_days owner to postgres;
alter table horsegpt.result_open_days enable row level security;

insert into horsegpt.telemetry_measures (app, measure, label, unit, how, mode, sort) values
  ('results-standings', 'searches', 'Searches', 'searches', 'tracked', 'add', 1),
  ('results-standings', 'search_empty', 'Searches with no result', 'searches', 'tracked', 'add', 2),
  ('results-standings', 'registry_read_ms', 'Results read time', 'ms', 'tracked', 'add', 3),
  ('results-standings', 'registry_errors', 'Results read errors', 'errors', 'tracked', 'add', 4),
  ('results-standings', 'horse_views', 'Horse page views', 'views', 'tracked', 'add', 5),
  ('results-standings', 'rider_views', 'Rider page views', 'views', 'tracked', 'add', 6),
  ('results-standings', 'runs_added', 'Runs added', 'runs', 'counted', 'set', 7),
  ('results-standings', 'runs_confirmed', 'Run confirmations', 'confirmations', 'counted', 'set', 8),
  ('results-standings', 'flags', 'Flags', 'flags', 'counted', 'set', 9),
  ('results-standings', 'appeals', 'Appeals and decisions', 'reviews', 'counted', 'set', 10),
  ('results-standings', 'horse_links', 'Horse links', 'links', 'counted', 'set', 11),
  ('results-standings', 'rider_claims', 'Rider claims', 'claims', 'counted', 'set', 12),
  ('results-standings', 'results_up_alerts', 'Results-up alerts', 'alerts', 'counted', 'set', 13),
  ('results-standings', 'public_event_views', 'Public event page views and shares', 'views', 'tracked', 'add', 14),
  ('results-standings', 'chances_views', 'Chances views', 'views', 'tracked', 'add', 15),
  ('results-standings', 'planner_adds', 'Where to enter opens', 'opens', 'tracked', 'add', 16),
  ('results-standings', 'ai_tool_calls', 'AI results tool calls', 'calls', 'tracked', 'add', 17),
  ('results-standings', 'standings_gap', 'Riders differing from official standings', 'riders', 'tracked', 'set', 18),
  ('results-standings', 'dup_money', 'Repeated money lines found', 'lines', 'tracked', 'set', 19),
  ('results-standings', 'offline_queue', 'Offline queue', 'items', 'tracked', 'set', 20),
  ('results-standings', 'follows_per_member', 'Follows per member', 'follows', 'counted', 'set', 21),
  ('results-standings', 'alerts_by_kind', 'Alerts by kind', 'alerts', 'counted', 'set', 22),
  ('results-standings', 'event_day_opens', 'Event day board opens', 'opens', 'tracked', 'add', 23),
  ('results-standings', 'run_time_error', 'Time-to-run estimate error', 'minutes', 'tracked', 'add', 24),
  ('results-standings', 'leaders_views', 'Leaders views', 'views', 'tracked', 'add', 25),
  ('results-standings', 'compare_uses', 'Compare uses', 'uses', 'tracked', 'add', 26),
  ('results-standings', 'share_cards', 'Share cards', 'cards', 'tracked', 'add', 27),
  ('results-standings', 'kudos', 'Kudos on results', 'kudos', 'tracked', 'add', 28),
  ('results-standings', 'challenges', 'Challenges started and finished', 'challenges', 'counted', 'set', 29),
  ('results-standings', 'picks', 'Picks made and fans returning', 'picks', 'counted', 'set', 30),
  ('results-standings', 'trivia_streak', 'Trivia streak length', 'days', 'counted', 'set', 31),
  ('results-standings', 'corrections', 'Corrections asked and fixed', 'corrections', 'counted', 'set', 32),
  ('results-standings', 'stale_sources', 'Sources older than the stale setting', 'sources', 'counted', 'set', 33),
  ('results-standings', 'open_days_week', 'Days a member opens Results per week', 'days', 'counted', 'set', 34)
on conflict (app, measure) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('results_health_days', '7'::jsonb, false, false, 'Days the StatBook health card compares (this period against the one before).', 'integer', 1, 90, false, 'Health card period', 'Results', 'days'),
  ('results_health_errors_max', '20'::jsonb, false, false, 'Results read errors in a day before admins get a stop-ship alert.', 'integer', 0, 100000, false, 'Read errors before alert', 'Results', 'errors'),
  ('results_health_gap_max', '25'::jsonb, false, false, 'Riders differing from official standings before admins get a stop-ship alert (when it also grew).', 'integer', 0, 100000, false, 'Standings gap before alert', 'Results', 'riders')
on conflict (key) do nothing;

-- Add to (or set) one tracked measure for today. Only the server calls it; nothing about the person is kept.
create function horsegpt.telemetry_track(p_app text, p_measure text, p_dim text default '', p_value numeric default 1)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_mode text;
begin
  select m.mode into v_mode from horsegpt.telemetry_measures m where m.app = p_app and m.measure = p_measure and m.how = 'tracked';
  if v_mode is null or coalesce(p_dim, '') !~ '^[a-z0-9_:.-]{0,60}$' or p_value is null or abs(p_value) > 1e9 then return false; end if;
  insert into horsegpt.telemetry_daily as d (day, app, measure, dim, total, n) values (current_date, p_app, p_measure, coalesce(p_dim, ''), p_value, 1)
  on conflict (day, app, measure, dim) do update
    set total = case when v_mode = 'set' then excluded.total else d.total + excluded.total end,
        n = case when v_mode = 'set' then 1 else d.n + 1 end, updated_at = now();
  return true;
end $$;
alter function horsegpt.telemetry_track(text, text, text, numeric) owner to postgres;
revoke all on function horsegpt.telemetry_track(text, text, text, numeric) from public;
grant execute on function horsegpt.telemetry_track(text, text, text, numeric) to service_role;

-- The return measure: the member opened Results today (one row a day at most).
create function horsegpt.results_opened() returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.result_open_days (member_id, day)
  select auth.uid(), current_date where auth.uid() is not null and horsegpt.is_member()
  on conflict do nothing;
$$;
alter function horsegpt.results_opened() owner to postgres;
revoke all on function horsegpt.results_opened() from public;
grant execute on function horsegpt.results_opened() to authenticated;

-- Count the "counted" measures for one day from the app's own tables (safe to run again: it sets, never adds).
create function horsegpt.results_telemetry_roll(p_day date default current_date) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int;
begin
  if auth.role() <> 'service_role' and not horsegpt.is_admin() then raise exception 'Only the server or an admin can run this' using errcode = '42501'; end if;
  with c(measure, dim, total, n) as (
    select 'runs_added', '', count(*), count(*) from horsegpt.app_runs where created_at::date = p_day
    union all select 'runs_confirmed', '', count(*), count(*) from horsegpt.result_reviews where kind = 'confirm' and created_at::date = p_day
    union all select 'flags', '', count(*), count(*) from horsegpt.result_reviews where kind = 'flag' and created_at::date = p_day
    union all select 'appeals', 'asked', count(*), count(*) from horsegpt.result_reviews where kind = 'appeal' and created_at::date = p_day
    union all select 'appeals', coalesce(decision, 'open'), count(*), count(*) from horsegpt.result_reviews where kind = 'decision' and created_at::date = p_day group by decision
    union all select 'horse_links', '', count(*), count(*) from horsegpt.result_horse_links where created_at::date = p_day
    union all select 'rider_claims', 'asked', count(*), count(*) from horsegpt.rider_record_claims where created_at::date = p_day
    union all select 'rider_claims', status, count(*), count(*) from horsegpt.rider_record_claims where decided_at::date = p_day group by status
    union all select 'results_up_alerts', 'sent', count(*), count(*) from horsegpt.result_alert_log where kind = 'results_up' and sent_at::date = p_day
    union all select 'results_up_alerts', 'opened', count(*), count(*) from horsegpt.result_alert_log where kind = 'results_up' and opened_at::date = p_day
    union all select 'follows_per_member', '', count(*), count(distinct member_id) from horsegpt.result_follows where created_at::date <= p_day
    union all select 'alerts_by_kind', kind || ':sent', count(*), count(*) from horsegpt.result_alert_log where sent_at::date = p_day and target_kind <> 'health' group by kind
    union all select 'alerts_by_kind', kind || ':opened', count(*), count(*) from horsegpt.result_alert_log where opened_at::date = p_day and target_kind <> 'health' group by kind
    union all select 'challenges', 'started', count(*), count(*) from horsegpt.result_challenges where created_at::date = p_day
    union all select 'challenges', 'finished', count(*), count(*) from horsegpt.result_challenges where scored_at::date = p_day
    union all select 'picks', 'made', count(*), count(*) from horsegpt.fan_pick_entries where created_at::date = p_day
    union all select 'picks', 'returning', count(distinct e.member_id), count(distinct e.member_id) from horsegpt.fan_pick_entries e
      where e.created_at::date = p_day and exists (select 1 from horsegpt.fan_pick_entries o where o.member_id = e.member_id and o.created_at::date < p_day)
    union all select 'trivia_streak', '', coalesce(sum(s.len), 0), count(*) from (
      select a.member_id, count(*) as len from (
        select x.member_id, x.d, x.d - (row_number() over (partition by x.member_id order by x.d))::int as grp
          from (select distinct member_id, created_at::date as d from horsegpt.trivia_answers where created_at::date <= p_day) x
      ) a group by a.member_id, a.grp having max(a.d) = p_day
    ) s
    union all select 'corrections', 'asked', count(*), count(*) from horsegpt.result_corrections where created_at::date = p_day
    union all select 'corrections', 'fixed', count(*), count(*) from horsegpt.result_corrections where status = 'fixed' and updated_at::date = p_day
    union all select 'stale_sources', '', count(*), count(*) from horsegpt.results_sources() s
      where not s.killed and s.stale
    union all select 'open_days_week', '', count(*), count(distinct member_id) from horsegpt.result_open_days where day between p_day - 6 and p_day
  )
  insert into horsegpt.telemetry_daily as d (day, app, measure, dim, total, n)
  select p_day, 'results-standings', c.measure, c.dim, c.total, c.n from c
  on conflict (day, app, measure, dim) do update set total = excluded.total, n = excluded.n, updated_at = now();
  get diagnostics v_n = row_count;
  if p_day = current_date then perform horsegpt.results_health_alerts(); end if;
  return v_n;
end $$;
alter function horsegpt.results_telemetry_roll(date) owner to postgres;
revoke all on function horsegpt.results_telemetry_roll(date) from public;
grant execute on function horsegpt.results_telemetry_roll(date) to authenticated, service_role;

-- Stop-ship alerts (D12) to every admin, once a day per kind: repeated money found, read errors over the Admin
-- threshold, or the gap to official standings over the threshold and growing.
create function horsegpt.results_health_alerts() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_day date := current_date;
  v_sent int := 0;
  v_log uuid;
  k record;
  a record;
begin
  if auth.role() <> 'service_role' and not horsegpt.is_admin() then raise exception 'Only the server or an admin can run this' using errcode = '42501'; end if;
  for k in
    select x.kind, x.title from (
      select 'dup_money' as kind, 'Results stop-ship: repeated money lines found' as title,
             coalesce((select sum(total) from horsegpt.telemetry_daily where day = v_day and app = 'results-standings' and measure = 'dup_money'), 0) > 0 as bad
      union all
      select 'registry_errors', 'Results stop-ship: read errors over the limit',
             coalesce((select sum(total) from horsegpt.telemetry_daily where day = v_day and app = 'results-standings' and measure = 'registry_errors'), 0)
               > horsegpt.results_setting_int('results_health_errors_max')
      union all
      select 'standings_gap', 'Results stop-ship: standings gap to official is growing',
             coalesce((select sum(total) from horsegpt.telemetry_daily where day = v_day and app = 'results-standings' and measure = 'standings_gap'), 0)
               > horsegpt.results_setting_int('results_health_gap_max')
             and coalesce((select sum(total) from horsegpt.telemetry_daily where day = v_day and app = 'results-standings' and measure = 'standings_gap'), 0)
               > coalesce((select sum(total) from horsegpt.telemetry_daily where day = v_day - 1 and app = 'results-standings' and measure = 'standings_gap'), 0)
      union all
      select 'stale_sources', 'Results: a source has not updated within the stale setting',
             exists (select 1 from horsegpt.results_sources() s where s.released and not s.killed and s.stale)
    ) x where x.bad
  loop
    for a in select ad.user_id from horsegpt.admins ad loop
      v_log := null;
      insert into horsegpt.result_alert_log (member_id, target_kind, target_ref, kind, about_ref)
      values (a.user_id, 'health', k.kind, 'health', v_day::text) on conflict do nothing returning id into v_log;
      continue when v_log is null;
      perform horsegpt.notify(a.user_id, 'account', 'results_health_' || k.kind, k.title, 'Open the StatBook health card for the numbers.',
                              '/results/studio#health', null, 'result_alert', v_log);
      v_sent := v_sent + 1;
    end loop;
  end loop;
  return v_sent;
end $$;
alter function horsegpt.results_health_alerts() owner to postgres;
revoke all on function horsegpt.results_health_alerts() from public;
grant execute on function horsegpt.results_health_alerts() to service_role;

-- The Admin Studio health card: every measure, this period against the one before (period is an Admin setting).
create function horsegpt.results_health_card()
returns table (measure text, label text, unit text, how text, sort smallint, dim text, today numeric, today_n bigint, now_total numeric, now_n bigint, before_total numeric, before_n bigint)
language plpgsql stable security definer set search_path = '' as $$
declare v_days int;
begin
  if not horsegpt.is_admin() then raise exception 'Only an admin can see this' using errcode = '42501'; end if;
  v_days := horsegpt.results_setting_int('results_health_days');
  return query
  select m.measure, m.label, m.unit, m.how, m.sort, coalesce(d.dim, ''),
         coalesce(sum(d.total) filter (where d.day = current_date), 0), coalesce(sum(d.n) filter (where d.day = current_date), 0)::bigint,
         coalesce(sum(d.total) filter (where d.day > current_date - v_days), 0), coalesce(sum(d.n) filter (where d.day > current_date - v_days), 0)::bigint,
         coalesce(sum(d.total) filter (where d.day <= current_date - v_days), 0), coalesce(sum(d.n) filter (where d.day <= current_date - v_days), 0)::bigint
    from horsegpt.telemetry_measures m
    left join horsegpt.telemetry_daily d on d.app = m.app and d.measure = m.measure and d.day > current_date - 2 * v_days
   where m.app = 'results-standings'
   group by m.measure, m.label, m.unit, m.how, m.sort, d.dim
   order by m.sort, coalesce(d.dim, '');
end $$;
alter function horsegpt.results_health_card() owner to postgres;
revoke all on function horsegpt.results_health_card() from public;
grant execute on function horsegpt.results_health_card() to authenticated;

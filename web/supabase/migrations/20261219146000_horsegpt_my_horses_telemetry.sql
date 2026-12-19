-- My Horses (StableBook) change file: telemetry, alerts and the health card (spec Section 10; build package W11).
--   1. telemetry_measures and telemetry_daily: the shared count tables (D11: core owns them at the join-up; StatBook
--      makes the same two tables, so both files use "if not exists" and the same columns). Counts only: no names, no
--      places, no numbers, no text, no member ids.
--   2. The 22 My Horses measurements as rows, and my_horses_alert_rules: each one's target and alert line, edited in
--      Admin Studio and logged (Kinnon: limits live in the database, not in code).
--   3. my_horses_track: screens and the server add to a tracked measurement; it never blocks a save.
--      my_horses_telemetry_roll counts the rest from My Horses' own tables and times the access check and the list
--      read on real rows. my_horses_alerts_run writes one admin_alerts row per rule per period (period_key stops
--      repeats); stop-ship alerts say so in their first word. my_horses_health is the Admin Studio card.
-- Undo: undo/UNDO_20261219146000_horsegpt_my_horses_telemetry.sql. Touches horsegpt only.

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
alter table horsegpt.telemetry_measures enable row level security;
create policy my_horses_measures_admin_read on horsegpt.telemetry_measures for select to authenticated using (horsegpt.is_admin());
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
alter table horsegpt.telemetry_daily enable row level security;
create policy my_horses_daily_admin_read on horsegpt.telemetry_daily for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.telemetry_daily to authenticated;

insert into horsegpt.telemetry_measures (app, measure, label, unit, how, mode, sort) values
  ('my-horses', 'saves_lost', 'Horse saves that never got lost', 'saves', 'counted', 'set', 1),
  ('my-horses', 'add_time_ms', 'Time to add a horse', 'ms', 'tracked', 'add', 2),
  ('my-horses', 'spoken_count_diff', 'Spoken count matches the screen', 'differences', 'tracked', 'add', 3),
  ('my-horses', 'list_ms', 'My Horses list speed', 'ms', 'counted', 'set', 4),
  ('my-horses', 'level_ms', 'Access check speed', 'ms', 'counted', 'set', 5),
  ('my-horses', 'picker_ms', 'Picker search speed', 'ms', 'tracked', 'add', 6),
  ('my-horses', 'public_card_renders', 'Public card visits the server drew', 'visits', 'tracked', 'add', 7),
  ('my-horses', 'registry_timeouts', 'Registry reads that ran out of time', 'percent', 'tracked', 'add', 8),
  ('my-horses', 'offline_queue', 'Changes waiting on phones over a day', 'changes', 'tracked', 'set', 9),
  ('my-horses', 'repeat_sends', 'Repeat sends caught', 'sends', 'tracked', 'add', 10),
  ('my-horses', 'pick_cards_old', 'Needs your pick cards open over 7 days', 'cards', 'counted', 'set', 11),
  ('my-horses', 'switch_diff', 'Switch-over compare differences', 'horses', 'counted', 'set', 12),
  ('my-horses', 'fixes_overdue', 'Fix requests past their days', 'requests', 'counted', 'set', 13),
  ('my-horses', 'claims_overdue', 'Claims past their days', 'claims', 'counted', 'set', 14),
  ('my-horses', 'chip_limit', 'People at the chip lookup limit', 'people', 'counted', 'set', 15),
  ('my-horses', 'locked_refusals', 'Locked field attempts', 'attempts', 'tracked', 'add', 16),
  ('my-horses', 'ai_proposals', 'AI and paper proposals turned down', 'percent', 'counted', 'set', 17),
  ('my-horses', 'voice_fixes', 'Voice read-back fixes', 'percent', 'tracked', 'add', 18),
  ('my-horses', 'error_screens', 'Error screens', 'percent', 'tracked', 'add', 19),
  ('my-horses', 'db_connections', 'Database connections in use', 'connections', 'counted', 'set', 20),
  ('my-horses', 'db_cpu', 'Database busy', 'percent', 'tracked', 'set', 21),
  ('my-horses', 'slowest_writes', 'Rate-limit table in the 10 slowest writes', 'yes', 'counted', 'set', 22)
on conflict (app, measure) do nothing;

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, nullable, label, category, unit) values
  ('my_horses_fix_days', '7'::jsonb, false, true, 'Days a horse fix request may wait before it counts as late.', 'integer', 1, 90, false, 'Fix request days', 'My Horses', 'days'),
  ('my_horses_claim_days', '7'::jsonb, false, true, 'Days a horse claim may wait before it counts as late.', 'integer', 1, 90, false, 'Claim days', 'My Horses', 'days'),
  ('my_horses_health_days', '14'::jsonb, false, true, 'Days the My Horses health card line shows.', 'integer', 7, 90, false, 'Health card days', 'My Horses', 'days')
on conflict (key) do nothing;

create table horsegpt.my_horses_alert_rules (
  measure text primary key,
  app text not null default 'my-horses' check (app = 'my-horses'),
  target text not null check (char_length(btrim(target)) between 1 and 120),
  alert_over numeric,
  per text not null default 'day' check (per in ('hour', 'day', 'week')),
  stop_ship boolean not null default false,
  screen text not null default '/admin/my-horses/health' check (screen ~ '^/admin/[a-z0-9/-]{1,80}$'),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  foreign key (app, measure) references horsegpt.telemetry_measures (app, measure) on delete cascade
);
alter table horsegpt.my_horses_alert_rules enable row level security;
create policy my_horses_alert_rules_admin_read on horsegpt.my_horses_alert_rules for select to authenticated using (horsegpt.is_admin());
grant select on horsegpt.my_horses_alert_rules to authenticated;

insert into horsegpt.my_horses_alert_rules (measure, target, alert_over, per, stop_ship, screen, active) values
  ('saves_lost', '0 lost', 0, 'day', true, '/admin/my-horses/health', true),
  ('add_time_ms', 'Voice 20 s, papers 45 s, typing 30 s', 45000, 'day', false, '/admin/my-horses/health', true),
  ('spoken_count_diff', '0 differences', 0, 'day', true, '/admin/my-horses/health', true),
  ('list_ms', 'Under 300 ms', 300, 'hour', false, '/admin/my-horses/health', true),
  ('level_ms', 'Under 5 ms', 10, 'hour', false, '/admin/my-horses/health', true),
  ('picker_ms', 'Under 150 ms', 300, 'hour', false, '/admin/my-horses/health', true),
  ('public_card_renders', 'Most visits from the cache (Vercel report)', null, 'day', false, '/admin/my-horses/health', false),
  ('registry_timeouts', 'Under 2%', 5, 'hour', false, '/admin/my-horses/health', true),
  ('offline_queue', 'Reported only', 50, 'day', false, '/admin/my-horses/health', true),
  ('repeat_sends', 'Reported only', null, 'day', false, '/admin/my-horses/health', false),
  ('pick_cards_old', 'Reported only', 20, 'day', false, '/admin/my-horses/health', true),
  ('switch_diff', '0 differences', 0, 'day', true, '/admin/my-horses/health', true),
  ('fixes_overdue', '0', 0, 'day', false, '/admin/my-horses/fixes', true),
  ('claims_overdue', '0', 0, 'day', false, '/admin/claims', true),
  ('chip_limit', 'Reported only', 0, 'day', false, '/admin/my-horses/chips', true),
  ('locked_refusals', 'Reported only', null, 'day', false, '/admin/my-horses/health', false),
  ('ai_proposals', 'Reported only', 50, 'week', false, '/admin/my-horses/health', true),
  ('voice_fixes', 'Under 15%', 25, 'week', false, '/admin/my-horses/words', true),
  ('error_screens', 'Under 0.5% per screen', 2, 'hour', false, '/admin/my-horses/health', true),
  ('db_connections', 'Under 70 of 90', 70, 'day', false, '/admin/my-horses/health', true),
  ('db_cpu', 'Under 60% (Supabase report)', 60, 'day', false, '/admin/my-horses/health', true),
  ('slowest_writes', 'Not in the 10 slowest', 0, 'day', false, '/admin/my-horses/health', true)
on conflict (measure) do nothing;

-- One number for a measurement over a period: ms are averages, percents are shares of their dims, the chip measure
-- is people at the limit three days running, the rest are sums.
create function horsegpt.my_horses_measure_value(p_measure text, p_from date, p_to date) returns numeric
  language sql stable security definer set search_path = '' as $$
  with d as (select dim, sum(total) t, sum(n) n from horsegpt.telemetry_daily
             where app = 'my-horses' and measure = p_measure and day between p_from and p_to group by dim)
  select case
    when p_measure like '%\_ms' escape '\' then (select round(sum(t) / nullif(sum(n), 0), 1) from d)
    when p_measure = 'registry_timeouts' then (select round(100 * sum(t) filter (where dim = 'timeout') / nullif(sum(t) filter (where dim = 'call'), 0), 1) from d)
    when p_measure = 'ai_proposals' then (select round(100 * sum(t) filter (where dim = 'declined') / nullif(sum(t) filter (where dim in ('declined', 'accepted')), 0), 1) from d)
    when p_measure = 'voice_fixes' then (select max(v) from (select round(100 * sum(t) filter (where dim like '%:fixed') / nullif(sum(t) filter (where dim like '%:saved'), 0), 1) v
                                          from d group by split_part(dim, ':', 1)) x)
    when p_measure = 'error_screens' then (select max(v) from (select round(100 * sum(t) filter (where dim like '%:error') / nullif(sum(t) filter (where dim like '%:visit'), 0), 1) v
                                          from d group by split_part(dim, ':', 1)) x)
    when p_measure = 'chip_limit' then (select sum(t) from d where dim = 'three_days')
    else (select sum(t) from d)
  end;
$$;
alter function horsegpt.my_horses_measure_value(text, date, date) owner to postgres;
revoke all on function horsegpt.my_horses_measure_value(text, date, date) from public, anon;
grant execute on function horsegpt.my_horses_measure_value(text, date, date) to authenticated, service_role;

-- Add to (or set) one tracked measurement for today. Signed-in screens and the server call it; a bad call is
-- ignored (false), never an error, so a save never fails because of telemetry.
create function horsegpt.my_horses_track(p_measure text, p_dim text default '', p_value numeric default 1) returns boolean
  language plpgsql security definer set search_path = '' as $$
declare v_mode text;
begin
  if (select auth.uid()) is null and (select auth.role()) is distinct from 'service_role' then return false; end if;
  select m.mode into v_mode from horsegpt.telemetry_measures m where m.app = 'my-horses' and m.measure = p_measure and m.how = 'tracked';
  if v_mode is null or coalesce(p_dim, '') !~ '^[a-z0-9_:.-]{0,60}$' or p_value is null or p_value < 0 or p_value > 1e7 then return false; end if;
  insert into horsegpt.telemetry_daily as d (day, app, measure, dim, total, n) values (current_date, 'my-horses', p_measure, coalesce(p_dim, ''), p_value, 1)
  on conflict (day, app, measure, dim) do update
    set total = case when v_mode = 'set' then excluded.total else d.total + excluded.total end,
        n = case when v_mode = 'set' then 1 else d.n + 1 end, updated_at = now();
  return true;
end $$;
alter function horsegpt.my_horses_track(text, text, numeric) owner to postgres;
revoke all on function horsegpt.my_horses_track(text, text, numeric) from public, anon;
grant execute on function horsegpt.my_horses_track(text, text, numeric) to authenticated, service_role;

create function horsegpt._my_horses_set(p_day date, p_measure text, p_dim text, p_total numeric, p_n bigint) returns void
  language sql security definer set search_path = '' as $$
  insert into horsegpt.telemetry_daily as d (day, app, measure, dim, total, n) values (p_day, 'my-horses', p_measure, p_dim, coalesce(p_total, 0), coalesce(p_n, 0))
  on conflict (day, app, measure, dim) do update set total = excluded.total, n = excluded.n, updated_at = now();
$$;
alter function horsegpt._my_horses_set(date, text, text, numeric, bigint) owner to postgres;
revoke all on function horsegpt._my_horses_set(date, text, text, numeric, bigint) from public, anon, authenticated;

-- Count the counted measurements for today from My Horses' own tables (safe to run again: it sets, never adds), and
-- time the access check and the list read on real rows. Only the server, the database owner or an admin.
create function horsegpt.my_horses_telemetry_roll() returns integer
  language plpgsql security definer set search_path = '' as $$
declare v_day date := current_date; v_t timestamptz; v_n int := 0; v_ms numeric := 0; r record; v_lim int; v_top int;
begin
  if coalesce((select auth.role()), '') in ('anon', 'authenticated') and not horsegpt.is_admin() then
    raise exception 'Only the server or an admin can run this' using errcode = '42501';
  end if;
  perform horsegpt._my_horses_set(v_day, 'saves_lost', '', (select count(*) from horsegpt.sync_ops where result is null and received_at < now() - interval '24 hours'), 1);
  perform horsegpt._my_horses_set(v_day, 'pick_cards_old', '', (select count(*) from horsegpt.horse_facts where state in ('suggested', 'conflict') and offered_at < now() - interval '7 days'), 1);
  perform horsegpt._my_horses_set(v_day, 'fixes_overdue', '', (select count(*) from horsegpt.data_fixes where target_kind = 'animal' and status = 'open'
    and created_at < now() - make_interval(days => horsegpt.setting_int('my_horses_fix_days'))), 1);
  perform horsegpt._my_horses_set(v_day, 'claims_overdue', '', (select count(*) from horsegpt.animal_transfers where kind = 'claim' and status = 'pending'
    and created_at < now() - make_interval(days => horsegpt.setting_int('my_horses_claim_days'))), 1);
  -- Switch-over compare: horses whose active owner ties and current member owner shares name different people.
  perform horsegpt._my_horses_set(v_day, 'switch_diff', '', (
    select count(*) from horsegpt.animals a
    where a.hidden_at is null and exists (select 1 from horsegpt.ownership_shares s where s.owned_kind = 'horse' and s.owned_id = a.id)
      and coalesce((select array_agg(t.party_user_id order by t.party_user_id) from horsegpt.animal_ties t
                    where t.animal_id = a.id and t.role = 'owner' and t.status = 'active' and t.party_user_id is not null), '{}')
          is distinct from
          coalesce((select array_agg(s.holder_user order by s.holder_user) from horsegpt.ownership_shares s
                    where s.owned_kind = 'horse' and s.owned_id = a.id and s.holder_kind = 'member' and s.ended_on is null), '{}')), 1);
  -- Chip limit: people who hit it today, and people who hit it on each of the last three days.
  v_lim := horsegpt.setting_int('chip_lookup_per_hour');
  perform horsegpt._my_horses_set(v_day, 'chip_limit', 'today', (select count(distinct user_id) from (
    select c.user_id from horsegpt.chip_lookups c where c.at::date = v_day
      and (select count(*) from horsegpt.chip_lookups x where x.user_id = c.user_id and x.at > c.at - interval '1 hour' and x.at <= c.at) >= v_lim) q), 1);
  perform horsegpt._my_horses_set(v_day, 'chip_limit', 'three_days', (select count(*) from (
    select c.user_id from horsegpt.chip_lookups c where c.at::date > v_day - 3
      and (select count(*) from horsegpt.chip_lookups x where x.user_id = c.user_id and x.at > c.at - interval '1 hour' and x.at <= c.at) >= v_lim
    group by c.user_id having count(distinct c.at::date) >= 3) q), 1);
  perform horsegpt._my_horses_set(v_day, 'ai_proposals', 'accepted', (select count(*) from horsegpt.horse_facts where source in ('ai', 'paper') and state in ('shown', 'replaced') and decided_at::date = v_day), 1);
  perform horsegpt._my_horses_set(v_day, 'ai_proposals', 'declined', (select count(*) from horsegpt.horse_facts where source in ('ai', 'paper') and state = 'declined' and decided_at::date = v_day), 1);
  perform horsegpt._my_horses_set(v_day, 'db_connections', '', (select count(*) from pg_catalog.pg_stat_activity where backend_type = 'client backend'), 1);
  -- The rate-limit table (chip_lookups) among the 10 slowest writes, when the statements view can be read.
  begin
    select count(*) into v_top from (select query from extensions.pg_stat_statements
      where query ~* '^\s*(insert|update|delete)' order by mean_exec_time desc limit 10) q where q.query ~* 'chip_lookups';
    perform horsegpt._my_horses_set(v_day, 'slowest_writes', '', least(v_top, 1), 1);
  exception when others then null;
  end;
  -- Timings on real rows: the access check for up to 50 horse and person pairs, the list read for up to 20 people.
  for r in select t.animal_id, t.party_user_id u from horsegpt.animal_ties t where t.status = 'active' and t.party_user_id is not null limit 50 loop
    v_t := clock_timestamp(); perform horsegpt.horse_level(r.animal_id, r.u);
    v_ms := v_ms + extract(epoch from clock_timestamp() - v_t) * 1000; v_n := v_n + 1;
  end loop;
  if v_n > 0 then perform horsegpt._my_horses_set(v_day, 'level_ms', '', round(v_ms, 3), v_n); end if;
  v_n := 0; v_ms := 0;
  for r in select distinct t.party_user_id u from horsegpt.animal_ties t where t.status = 'active' and t.party_user_id is not null limit 20 loop
    v_t := clock_timestamp();
    perform count(*) from horsegpt.animals a where a.hidden_at is null and (a.owner_id = r.u or exists (
      select 1 from horsegpt.animal_ties t where t.animal_id = a.id and t.party_user_id = r.u and t.status = 'active'));
    v_ms := v_ms + extract(epoch from clock_timestamp() - v_t) * 1000; v_n := v_n + 1;
  end loop;
  if v_n > 0 then perform horsegpt._my_horses_set(v_day, 'list_ms', '', round(v_ms, 3), v_n); end if;
  return (select count(*)::int from horsegpt.telemetry_daily where app = 'my-horses' and day = v_day);
end $$;
alter function horsegpt.my_horses_telemetry_roll() owner to postgres;
revoke all on function horsegpt.my_horses_telemetry_roll() from public, anon;
grant execute on function horsegpt.my_horses_telemetry_roll() to authenticated, service_role;

-- Check every active rule; over its line writes one admin_alerts row for this hour, day or week. Stop-ship rules start
-- their message with "Stop-ship". Returns how many new alerts were written.
create function horsegpt.my_horses_alerts_run() returns integer
  language plpgsql security definer set search_path = '' as $$
declare r record; v numeric; v_from date; v_period text; v_new int := 0; v_label text;
begin
  if coalesce((select auth.role()), '') in ('anon', 'authenticated') and not horsegpt.is_admin() then
    raise exception 'Only the server or an admin can run this' using errcode = '42501';
  end if;
  for r in select * from horsegpt.my_horses_alert_rules where active and alert_over is not null loop
    v_from := case r.per when 'week' then current_date - 6 else current_date end;
    v := horsegpt.my_horses_measure_value(r.measure, v_from, current_date);
    continue when v is null or v <= r.alert_over;
    v_period := case r.per when 'hour' then to_char(now(), 'YYYY-MM-DD"T"HH24') when 'week' then to_char(now(), 'IYYY-"W"IW') else to_char(now(), 'YYYY-MM-DD') end;
    select m.label into v_label from horsegpt.telemetry_measures m where m.app = 'my-horses' and m.measure = r.measure;
    insert into horsegpt.admin_alerts (kind, period_key, message)
    values ('other', 'my_horses.' || r.measure || ':' || v_period,
            left(case when r.stop_ship then 'Stop-ship. ' else '' end || 'My Horses: ' || v_label || ' is ' || v || ', over the line of ' || r.alert_over
                 || ' (target: ' || r.target || '). Open ' || r.screen, 1000))
    on conflict (kind, period_key) do nothing;
    if found then v_new := v_new + 1; end if;
  end loop;
  return v_new;
end $$;
alter function horsegpt.my_horses_alerts_run() owner to postgres;
revoke all on function horsegpt.my_horses_alerts_run() from public, anon;
grant execute on function horsegpt.my_horses_alerts_run() to authenticated, service_role;

-- The Admin Studio card: every measurement with today's number, its target and line, its state, and the last days.
create function horsegpt.my_horses_health()
  returns table (measure text, label text, unit text, how text, today numeric, target text, alert_over numeric, per text,
                 stop_ship boolean, active boolean, state text, line numeric[], sort smallint)
  language plpgsql stable security definer set search_path = '' as $$
declare v_days int := horsegpt.setting_int('my_horses_health_days');
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  return query
  select m.measure, m.label, m.unit, m.how, x.v, r.target, r.alert_over, r.per, r.stop_ship, r.active,
         case when x.v is null then 'none' when r.alert_over is null or not r.active then 'reported'
              when x.v > r.alert_over then 'alert' when x.v > r.alert_over * 0.8 then 'watch' else 'ok' end,
         (select array_agg(horsegpt.my_horses_measure_value(m.measure, g::date, g::date) order by g)
            from generate_series(current_date - (v_days - 1), current_date, interval '1 day') g),
         m.sort
  from horsegpt.telemetry_measures m
  left join horsegpt.my_horses_alert_rules r on r.measure = m.measure
  cross join lateral (select horsegpt.my_horses_measure_value(m.measure, case r.per when 'week' then current_date - 6 else current_date end, current_date) v) x
  where m.app = 'my-horses'
  order by m.sort;
end $$;
alter function horsegpt.my_horses_health() owner to postgres;
revoke all on function horsegpt.my_horses_health() from public, anon;
grant execute on function horsegpt.my_horses_health() to authenticated, service_role;

-- Admin Studio: change one rule's line, how often it checks, or switch it off. Logged.
create function horsegpt.my_horses_alert_rule_save(p_measure text, p_target text, p_alert_over numeric, p_per text, p_active boolean) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_old jsonb;
begin
  if not horsegpt.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select to_jsonb(r) into v_old from horsegpt.my_horses_alert_rules r where r.measure = p_measure;
  if v_old is null then raise exception 'HG_NO_RULE' using errcode = '22023'; end if;
  update horsegpt.my_horses_alert_rules set target = coalesce(nullif(btrim(p_target), ''), target), alert_over = p_alert_over,
         per = coalesce(p_per, per), active = coalesce(p_active, active), updated_at = now()
   where measure = p_measure;
  perform horsegpt.audit_write('my_horses.alert_rule', 'telemetry', p_measure, v_old,
    (select to_jsonb(r) from horsegpt.my_horses_alert_rules r where r.measure = p_measure), null);
end $$;
alter function horsegpt.my_horses_alert_rule_save(text, text, numeric, text, boolean) owner to postgres;
revoke all on function horsegpt.my_horses_alert_rule_save(text, text, numeric, text, boolean) from public, anon;
grant execute on function horsegpt.my_horses_alert_rule_save(text, text, numeric, text, boolean) to authenticated, service_role;

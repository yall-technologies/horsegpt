-- The four signals of a running app: speed (good and failed answers apart), traffic, errors and how full the database is.
-- Counts per minute, part of the app and speed step. Never says who: no member, no address with an id, no search words.
-- Adds one table, two settings, three alert limits and four functions. Changes no saved row.
-- Undo: supabase/undo/UNDO_20261224183000_horsegpt_live_signals.sql
create table if not exists horsegpt.signal_minutes (
  id uuid primary key default gen_random_uuid(),
  minute timestamptz not null,
  area text not null check (area ~ '^(page|api):[a-z][a-z0-9-]{0,39}$'),
  outcome text not null check (outcome in ('ok', 'failed', 'crash')),
  up_to_ms integer not null check (up_to_ms between 0 and 1000000),
  hits integer not null check (hits > 0),
  unique (minute, area, outcome, up_to_ms)
);
alter table horsegpt.signal_minutes enable row level security;
alter table horsegpt.signal_minutes force row level security;
revoke all on horsegpt.signal_minutes from public, anon, authenticated;
comment on table horsegpt.signal_minutes is 'How many answers each part of the app gave per minute, how fast and whether they worked. Never says who asked.';

insert into horsegpt.system_settings (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('signals_sample_percent', '100'::jsonb, false, false, 'What share of visits measure speed and errors for the Live numbers page. 0 turns it off.', 'integer', 0, 100, null, false, 'Visits measured', 'Live numbers', 'percent'),
  ('signals_sends_per_hour', '120'::jsonb, false, false, 'How many times an hour one member''s app may send its counts. More than this are not counted.', 'integer', 0, 1000, null, false, 'Counts sent per member an hour', 'Live numbers', 'times')
on conflict (key) do nothing;
insert into horsegpt.setting_definitions (key, app_id, category, value_type, bounds_json, unit, label, help_text, risk_level)
select s.key, 'admin-support', s.category, s.value_kind, jsonb_build_object('min', s.min_value, 'max', s.max_value), s.unit, s.label, s.description, 'low'
  from horsegpt.system_settings s where s.key in ('signals_sample_percent', 'signals_sends_per_hour')
on conflict (key) do nothing;

-- No phone alert is sent for these yet, so phone_alert stays off.
insert into horsegpt.slo_rules (rule_key, label, threshold_int, phone_alert, enabled) values
  ('signal_speed_ms', '95 of 100 answers within (thousandths of a second)', 500, false, true),
  ('signal_failed_per_1000', 'Failed answers per 1,000', 10, false, true),
  ('signal_db_full_percent', 'Database connections in use (percent)', 80, false, true)
on conflict (rule_key) do nothing;

-- One member's app sends the counts of the last minute. Anything that isn't a known part and speed step is dropped.
create or replace function horsegpt.signals_note(p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not horsegpt.is_member() then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 100 then raise exception 'HG_BAD_COUNTS' using errcode = '22023'; end if;
  if not horsegpt_lockbox.rate_ok('signals', (select auth.uid())::text, coalesce(horsegpt.setting_int('signals_sends_per_hour'), 120), interval '1 hour') then return 0; end if;
  insert into horsegpt.signal_minutes as s (minute, area, outcome, up_to_ms, hits)
  select date_trunc('minute', now()), r.area, r.outcome, r.up_to_ms, sum(least(r.hits, 1000))::integer
    from jsonb_to_recordset(p_rows) r (area text, outcome text, up_to_ms integer, hits integer)
   where r.area ~ '^(page|api):[a-z][a-z0-9-]{0,39}$' and r.outcome in ('ok', 'failed') and r.hits > 0
     and r.up_to_ms in (100, 200, 300, 500, 800, 1200, 2000, 4000, 8000, 1000000)
   group by 2, 3, 4 order by 2, 3, 4
  on conflict (minute, area, outcome, up_to_ms) do update set hits = s.hits + excluded.hits;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- The server counts its own crashes, also for people who aren't signed in.
create or replace function horsegpt.svc_signal_crash(p_area text)
returns void language sql security definer set search_path = '' as $$
  insert into horsegpt.signal_minutes as s (minute, area, outcome, up_to_ms, hits)
  select date_trunc('minute', now()), p_area, 'crash', 0, 1 where p_area ~ '^(page|api):[a-z][a-z0-9-]{0,39}$'
  on conflict (minute, area, outcome, up_to_ms) do update set hits = s.hits + 1
$$;

-- The speed step that p_share of the answers stayed within. Null when nothing was measured.
create or replace function horsegpt.signal_speed(p_since timestamptz, p_outcome text, p_area text, p_share numeric)
returns integer language sql stable security definer set search_path = '' as $$
  with b as (
    select s.up_to_ms, sum(sum(s.hits)) over (order by s.up_to_ms) as so_far, sum(sum(s.hits)) over () as total
      from horsegpt.signal_minutes s
     where s.minute >= p_since and s.outcome = p_outcome and (p_area is null or s.area = p_area)
     group by s.up_to_ms
  )
  select min(b.up_to_ms) from b where b.so_far >= b.total * p_share
$$;

create or replace function horsegpt.admin_signals(p_minutes integer default 60)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_min integer := least(greatest(coalesce(p_minutes, 60), 5), 1440);
  v_since timestamptz := date_trunc('minute', now()) - make_interval(mins => v_min);
begin
  if not horsegpt.is_admin() then raise exception 'HG_ADMIN_ONLY' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'minutes', v_min,
      'answers', coalesce(sum(s.hits) filter (where s.outcome <> 'crash'), 0),
      'failed', coalesce(sum(s.hits) filter (where s.outcome = 'failed'), 0),
      'crashes', coalesce(sum(s.hits) filter (where s.outcome = 'crash'), 0),
      'busiest_minute', coalesce((select max(m.n) from (select sum(x.hits) n from horsegpt.signal_minutes x where x.minute >= v_since and x.outcome <> 'crash' group by x.minute) m), 0),
      'ok_half_ms', horsegpt.signal_speed(v_since, 'ok', null, 0.5),
      'ok_most_ms', horsegpt.signal_speed(v_since, 'ok', null, 0.95),
      'failed_most_ms', horsegpt.signal_speed(v_since, 'failed', null, 0.95),
      'connections', (select count(*) from pg_catalog.pg_stat_activity a where a.backend_type = 'client backend'),
      'connections_max', current_setting('max_connections')::integer,
      'longest_query_s', (select coalesce(max(extract(epoch from now() - a.query_start)), 0)::integer from pg_catalog.pg_stat_activity a where a.state = 'active' and a.pid <> pg_backend_pid() and a.backend_type = 'client backend'),
      'limits', (select coalesce(jsonb_object_agg(r.rule_key, r.threshold_int), '{}') from horsegpt.slo_rules r where r.enabled and r.rule_key like 'signal\_%'),
      'areas', (select coalesce(jsonb_agg(to_jsonb(q) order by q.most_ms desc nulls last, q.answers desc), '[]') from (
          select x.area, sum(x.hits) filter (where x.outcome <> 'crash') as answers, coalesce(sum(x.hits) filter (where x.outcome <> 'ok'), 0) as failed,
                 horsegpt.signal_speed(v_since, 'ok', x.area, 0.95) as most_ms
            from horsegpt.signal_minutes x where x.minute >= v_since group by x.area order by 4 desc nulls last, 2 desc nulls last limit 12) q))
      from horsegpt.signal_minutes s where s.minute >= v_since);
end $$;

revoke all on function horsegpt.signals_note(jsonb), horsegpt.svc_signal_crash(text), horsegpt.signal_speed(timestamptz, text, text, numeric), horsegpt.admin_signals(integer) from public, anon, authenticated;
grant execute on function horsegpt.signals_note(jsonb), horsegpt.admin_signals(integer) to authenticated;
grant execute on function horsegpt.svc_signal_crash(text) to service_role;

insert into core.node_sources
  (home_table, id_column, key_columns, entity_type, kind, kind_column, label_column, owner_column, owner_relation, private_links, on_demand, description)
values ('signal_minutes', 'id', '{id}', 'document_artifact', 'signal_minute', null, null, null, 'belongs_to', true, true, 'Speed and error counts of one minute, made a node when first looked up')
on conflict (home_table) do nothing;
drop trigger if exists signal_minutes_node on horsegpt.signal_minutes;
create trigger signal_minutes_node after delete on horsegpt.signal_minutes for each row execute function core.sync_node_trigger();

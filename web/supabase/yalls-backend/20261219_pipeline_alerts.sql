-- Add-only (Dec 19 2026): break alerts for the data pulls, so a broken site, an expired login or a changed
-- page is flagged instead of failing quietly. New table and view, plus nullable columns on pipeline.load_runs.
-- Scheduler code: scripts/loaders/pipeline/{health,alerts,notify}.py. Undo: UNDO_20261219_pipeline_alerts.sql.

-- 1) What each pull brought back (rows in the pull file, pages it had to skip, seconds, cut short by time).
alter table pipeline.load_runs add column if not exists rows_pulled bigint;
alter table pipeline.load_runs add column if not exists pages_skipped integer;
alter table pipeline.load_runs add column if not exists pull_seconds integer;
alter table pipeline.load_runs add column if not exists partial boolean not null default false;
alter table pipeline.load_runs add column if not exists git_commit text;

-- 2) One open alert per site and kind. A repeat bumps times_seen; a clean run closes it (resolved_at).
create table if not exists pipeline.alerts (
  id bigint generated always as identity primary key,
  source_slug text not null references pipeline.sources(slug),
  kind text not null check (kind in ('login_expired', 'blocked', 'zero_rows', 'row_drop', 'schema_drift',
    'quality_failed', 'pages_skipped', 'pull_failed', 'load_failed', 'timeout', 'runbook_missing')),
  detail text not null,
  load_run_id bigint references pipeline.load_runs(id),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  times_seen integer not null default 1,
  resolved_at timestamptz,
  github_issue integer,
  issue_closed_at timestamptz);
create unique index if not exists alerts_one_open on pipeline.alerts (source_slug, kind) where resolved_at is null;

-- 3) Alert limits are rules in the database (edit here, later from Admin Studio).
insert into pipeline.settings (key, value, note) values
  ('alert_row_drop_pct', 50, 'alert when a pull brings back this % fewer rows than the last good pull'),
  ('alert_pages_skipped_pct', 20, 'alert when this % of pages in one pull had to be skipped'),
  ('alert_schema_fill_min_pct', 1, 'a runbook field filled on fewer than this % of pulled rows counts as a site change')
on conflict (key) do nothing;

-- 4) One line per site for the Admin Studio health screen.
create or replace view pipeline.source_health as
select s.slug, s.name, s.login, s.enabled, s.client_module, s.repull_every, s.last_pulled_at, s.next_pull_at,
       r.status as last_status, r.rows_pulled as last_rows_pulled, r.finished_at as last_finished_at,
       coalesce(a.open_alerts, '') as open_alerts, coalesce(a.open_count, 0) as open_count
from pipeline.sources s
left join lateral (select status, rows_pulled, finished_at from pipeline.load_runs l
                   where l.source_slug = s.slug order by l.id desc limit 1) r on true
left join lateral (select string_agg(kind, ', ' order by kind) open_alerts, count(*) open_count
                   from pipeline.alerts x where x.source_slug = s.slug and x.resolved_at is null) a on true;

-- 5) Sources the Mac session built clients for since the first seed.
insert into pipeline.sources (slug, name, url, kind, login, rank, repull_every, fields_wanted, client_module, note)
values ('sgp_events', 'SGP Event Manager', 'https://www.sgpevents.net', 'barrel entry + results', 'none', 32,
        interval '1 day', 'events, classes, results with horse registration number and owner', 'sgp_events',
        'Added Dec 19 2026 from the Platforms tab of the TDC sheet')
on conflict (slug) do nothing;
update pipeline.sources set client_module = slug, updated_at = now()
 where slug in ('wpra', 'nbha') and client_module is null;
update pipeline.sources set login = 'own', note = 'results pages need a signed-in account (found Dec 19 2026)',
       updated_at = now() where slug = 'saddlebook' and login = 'none';

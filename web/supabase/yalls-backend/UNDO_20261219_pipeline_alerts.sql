-- Undo of 20261219_pipeline_alerts.sql: removes only what that file added. Do not run unless reverting it.
update pipeline.sources set login = 'none', note = null, updated_at = now()
 where slug = 'saddlebook' and note = 'results pages need a signed-in account (found Dec 19 2026)';
update pipeline.sources set client_module = null, updated_at = now() where slug in ('wpra', 'nbha');
delete from pipeline.sources s where s.slug = 'sgp_events'
  and not exists (select 1 from pipeline.load_runs l where l.source_slug = s.slug);
drop view if exists pipeline.source_health;
delete from pipeline.settings where key in ('alert_row_drop_pct', 'alert_pages_skipped_pct', 'alert_schema_fill_min_pct');
drop table if exists pipeline.alerts;
alter table pipeline.load_runs drop column if exists git_commit;
alter table pipeline.load_runs drop column if exists partial;
alter table pipeline.load_runs drop column if exists pull_seconds;
alter table pipeline.load_runs drop column if exists pages_skipped;
alter table pipeline.load_runs drop column if exists rows_pulled;

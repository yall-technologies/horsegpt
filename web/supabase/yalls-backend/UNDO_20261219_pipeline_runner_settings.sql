-- Undo for 20261219_pipeline_runner_settings.sql: drops the range check and removes the four rows; the runner
-- falls back to its code defaults.
alter table pipeline.settings drop constraint if exists settings_runner_limits;
delete from pipeline.settings
 where key in ('alert_overdue_hours', 'run_load_reserve_s', 'run_after_load_max_repeats', 'run_job_slack_s');

-- Runner limits as Admin-editable settings (were code defaults in scripts/loaders/pipeline/run_due.py).
-- Add-only: new rows in pipeline.settings; existing values are never changed.
insert into pipeline.settings (key, value, note) values
  ('alert_overdue_hours', 6, 'a source skipped for time raises a timeout alert once it has been due this many hours'),
  ('run_load_reserve_s', 300, 'seconds of each run kept back from pulling for the load, checks and after_load steps'),
  ('run_after_load_max_repeats', 50, 'most passes of one repeating after_load step in a run'),
  ('run_job_slack_s', 600, 'seconds between the pulling budget and the job timeout; caps the summary rebuild')
on conflict (key) do nothing;

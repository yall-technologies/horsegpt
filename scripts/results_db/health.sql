-- What needs a person in the results database: broken pulls, pulls that stopped, nightly jobs that failed. Counts and
-- job names only.
select json_build_object(
  'entries', (select json_agg(name order by version) from supabase_migrations.schema_migrations),
  'open_alerts', (select coalesce(json_object_agg(kind, n), '{}') from
    (select kind, count(*) as n from pipeline.alerts where resolved_at is null group by kind) a),
  'late_pulls', (select count(*) from pipeline.sources where enabled and next_pull_at < now() - interval '1 day'),
  'last_pull', (select max(last_pulled_at)::date from pipeline.sources),
  'jobs_seen', (select count(*) from cron.job where active),
  'failed_jobs', (select coalesce(json_agg(j.jobname order by j.jobname), '[]') from cron.job j
    where j.active and (select d.status from cron.job_run_details d where d.jobid = j.jobid
      order by d.start_time desc limit 1) = 'failed'));

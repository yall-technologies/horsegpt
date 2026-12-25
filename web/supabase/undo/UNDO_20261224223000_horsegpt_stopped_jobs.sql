-- Undo of 20261224223000_horsegpt_stopped_jobs.sql. Removes the watch and its own lines; no timed job is touched.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-jobs-check';
  end if;
end $$;
drop function if exists horsegpt.job_watch_forget(uuid, text);
drop function if exists horsegpt.run_jobs_check();
drop table if exists horsegpt.job_watch;
drop function if exists horsegpt.job_longest_gap(text);
delete from core.node_sources where home_table = 'job_watch';
delete from horsegpt.setting_definitions where key = 'job_late_minutes';
delete from horsegpt.system_settings where key = 'job_late_minutes';

-- Undo of 20261224195000_horsegpt_evening_report.sql. Reports already made stay in their table, which was there before.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-evening-report';
  end if;
end $$;
drop function if exists horsegpt.run_evening_report();
drop function if exists horsegpt.report_counts(timestamptz);
delete from horsegpt.setting_definitions where key = 'evening_report_hour';
delete from horsegpt.system_settings where key = 'evening_report_hour';

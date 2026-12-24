-- Undo 20261224189000. Reminders already sent stay in members' alerts. The Plans page goes back to opening on monthly prices.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-plan-reminders';
  end if;
end $$;
drop function if exists horsegpt.run_plan_reminders();
delete from horsegpt.setting_definitions where key in ('failed_payment_reminders', 'failed_payment_reminder_gap_days', 'win_back_after_days');
delete from horsegpt.system_settings where key in ('failed_payment_reminders', 'failed_payment_reminder_gap_days', 'win_back_after_days');
delete from horsegpt.feature_flags where key = 'yearly_plan_first';

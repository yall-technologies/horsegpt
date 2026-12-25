-- Undoes 20261224199000. The two email columns and the notices already made stay, so no record is lost.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'horsegpt-member-alerts';
  end if;
end $$;
drop trigger if exists result_uploads_tell on horsegpt.result_uploads;
drop trigger if exists classes_tell_results on horsegpt.classes;
create or replace function horsegpt.push_tick()
returns text language plpgsql security definer set search_path = '' as $$
begin
  delete from horsegpt_lockbox.push_queue where created_at < now() - make_interval(mins => coalesce(horsegpt.setting_int('phone_alert_give_up_minutes'), 60));
  if not horsegpt.phone_alerts_on() or not exists (select 1 from horsegpt_lockbox.push_queue where next_at <= now()) then return 'idle'; end if;
  return horsegpt.push_wake();
end $$;
drop function if exists horsegpt.tell_new_results();
drop function if exists horsegpt.new_result_listeners(uuid, uuid);
drop function if exists horsegpt.run_member_alerts();
drop function if exists horsegpt.svc_email_claim(integer);
drop function if exists horsegpt.svc_email_result(uuid, text);
drop function if exists horsegpt.notice_email_due(horsegpt.notifications);
drop function if exists horsegpt.notice_emails_on();
delete from horsegpt.setting_definitions where key in ('notice_emails', 'notice_email_wait_minutes', 'notice_email_give_up_hours', 'coggins_alert_days', 'coggins_alert_again_days');
delete from horsegpt.system_settings where key in ('notice_emails', 'notice_email_wait_minutes', 'notice_email_give_up_hours', 'coggins_alert_days', 'coggins_alert_again_days');

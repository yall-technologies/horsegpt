-- Undoes 20261224163000. Nothing is sent to phones; every notice stays in the app. Phones members turned on have to be turned on again if this comes back.
-- The pg_net extension stays installed, because other jobs may use it.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'horsegpt-phone-alerts';
  end if;
end $$;
drop trigger if exists notifications_push on horsegpt.notifications;
drop function if exists horsegpt.queue_push();
drop function if exists horsegpt.push_tick();
drop function if exists horsegpt.push_wake();
drop function if exists horsegpt.svc_push_result(uuid, text);
drop function if exists horsegpt.svc_push_claim(integer);
drop function if exists horsegpt.svc_push_keys(text, text);
drop function if exists horsegpt.svc_push_word_ok(text);
drop function if exists horsegpt.push_device_remove(text);
drop function if exists horsegpt.push_device_save(text, text, text, text);
drop function if exists horsegpt.phone_alerts_on();
delete from core.node_sources where home_table = 'push_devices';
drop table if exists horsegpt_lockbox.push_queue;
drop table if exists horsegpt_lockbox.push_keys;
drop table if exists horsegpt.push_devices;
alter table horsegpt.notification_prefs drop column if exists push;
delete from horsegpt.setting_definitions where key in ('phone_alerts', 'phone_alert_url', 'phone_alert_give_up_minutes');
delete from horsegpt.system_settings where key in ('phone_alerts', 'phone_alert_url', 'phone_alert_give_up_minutes');

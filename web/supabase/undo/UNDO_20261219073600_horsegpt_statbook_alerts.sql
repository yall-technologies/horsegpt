-- Undo for migrations/20261219073600_horsegpt_statbook_alerts.sql (StatBook alert delivery and weekly digest).
-- Removes only what that file added. Notifications already sent stay with their members.

drop function if exists horsegpt.results_digest();
drop function if exists horsegpt.results_class_alerts();
drop trigger if exists results_alert_on_post on horsegpt.results;
drop function if exists horsegpt.results_alert_on_post();
drop function if exists horsegpt.results_send_alert(text, text, text, text, text, text, text);
drop function if exists horsegpt.set_follow_lead(text, text, int);
delete from horsegpt.system_settings where key = 'results_alert_batch';
alter table horsegpt.result_follows drop column if exists lead_minutes;

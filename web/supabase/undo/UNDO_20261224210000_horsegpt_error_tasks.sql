-- Undo of 20261224210000_horsegpt_error_tasks.sql. Undo this branch's code first: the app calls these functions.
-- The error counts are dropped with their table. Tasks already opened stay, under the kind "other". Neither holds names, phones or emails.
drop function if exists horsegpt.error_note(text, text, text);
drop function if exists horsegpt.svc_error_note(text, text, text);
delete from core.node_sources where home_table = 'app_errors';
drop table if exists horsegpt.app_errors;
update horsegpt.admin_alerts set kind = 'other' where kind = 'error_spike';
alter table horsegpt.admin_alerts drop constraint if exists admin_alerts_kind_check;
alter table horsegpt.admin_alerts add constraint admin_alerts_kind_check
  check (kind in ('payment_failed', 'webhook_failed', 'chargeback', 'other'));
delete from horsegpt.setting_definitions where key in ('error_task_after', 'error_task_minutes', 'error_notes_per_hour');
delete from horsegpt.system_settings where key in ('error_task_after', 'error_task_minutes', 'error_notes_per_hour');

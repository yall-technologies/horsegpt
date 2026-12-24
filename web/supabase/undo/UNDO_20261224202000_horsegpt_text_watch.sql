-- Undo SAAS-190. The saved outcomes go with the table; notices already sent stay, filed under "other".
drop function if exists horsegpt.admin_text_health();
drop function if exists horsegpt.svc_text_outcome(text, text, integer);
drop function if exists horsegpt.text_counts();
drop table if exists horsegpt_lockbox.text_outcomes;
update horsegpt.admin_alerts set kind = 'other', period_key = 'text_failed:' || period_key where kind = 'text_failed';
alter table horsegpt.admin_alerts drop constraint if exists admin_alerts_kind_check;
alter table horsegpt.admin_alerts add constraint admin_alerts_kind_check check (kind in ('payment_failed', 'webhook_failed', 'chargeback', 'other'));
delete from horsegpt.setting_definitions where key in ('text_fail_alert_percent', 'text_fail_min_count', 'text_fail_window_hours');
delete from horsegpt.system_settings where key in ('text_fail_alert_percent', 'text_fail_min_count', 'text_fail_window_hours');

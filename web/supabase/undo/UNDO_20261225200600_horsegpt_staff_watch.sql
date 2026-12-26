-- Undo of 20261225200600_horsegpt_staff_watch.sql. Undo the code first, and stop the timed job that calls /api/cron/admin.
-- Alerts and evening reports already written stay.
drop function if exists horsegpt.admin_source_set(text, uuid, jsonb, text);
drop function if exists horsegpt.admin_sources();
drop function if exists horsegpt.admin_history_export(timestamptz, timestamptz, text);
drop function if exists horsegpt.admin_history(text, uuid, text, text, timestamptz, timestamptz, bigint, integer);
drop function if exists horsegpt.admin_watch_now();
drop function if exists horsegpt.svc_watch();
drop function if exists horsegpt.watch_alert(text, text, integer, text);
drop function if exists horsegpt.watch_counts();
delete from horsegpt.rule_facts where source = 'health' and split_part(rule_key, '.', 1) in ('tickets_late', 'reports_waiting', 'legal_late', 'looks_waiting');
delete from horsegpt.slo_rules where rule_key in ('tickets_late', 'reports_waiting', 'legal_late', 'looks_waiting');
delete from horsegpt.setting_definitions where key in ('evening_report_hour', 'staff_time_zone');
delete from horsegpt.system_settings where key in ('evening_report_hour', 'staff_time_zone');

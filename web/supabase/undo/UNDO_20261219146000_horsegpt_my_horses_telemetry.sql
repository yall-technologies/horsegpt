-- Undo for 20261219146000_horsegpt_my_horses_telemetry.sql (My Horses W11). Removes the My Horses functions, the
-- alert rules table, the three settings, the My Horses measurement rows (their daily rows go with them) and this file's
-- read policies. telemetry_measures and telemetry_daily stay: they are shared (StatBook makes them too).
drop function if exists horsegpt.my_horses_alert_rule_save(text, text, numeric, text, boolean);
drop function if exists horsegpt.my_horses_health();
drop function if exists horsegpt.my_horses_alerts_run();
drop function if exists horsegpt.my_horses_telemetry_roll();
drop function if exists horsegpt._my_horses_set(date, text, text, numeric, bigint);
drop function if exists horsegpt.my_horses_track(text, text, numeric);
drop function if exists horsegpt.my_horses_measure_value(text, date, date);
drop table if exists horsegpt.my_horses_alert_rules;
delete from horsegpt.telemetry_measures where app = 'my-horses';
drop policy if exists my_horses_daily_admin_read on horsegpt.telemetry_daily;
drop policy if exists my_horses_measures_admin_read on horsegpt.telemetry_measures;
delete from horsegpt.system_settings where key in ('my_horses_fix_days', 'my_horses_claim_days', 'my_horses_health_days');

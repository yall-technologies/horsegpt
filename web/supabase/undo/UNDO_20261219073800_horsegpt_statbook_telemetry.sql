-- Undo of 20261219073800_horsegpt_statbook_telemetry.sql (StatBook telemetry and health card).
drop function if exists horsegpt.results_health_card();
drop function if exists horsegpt.results_health_alerts();
drop function if exists horsegpt.results_telemetry_roll(date);
drop function if exists horsegpt.results_opened();
drop function if exists horsegpt.telemetry_track(text, text, text, numeric);
delete from horsegpt.system_settings where key in ('results_health_days', 'results_health_errors_max', 'results_health_gap_max');
drop table if exists horsegpt.result_open_days;
drop table if exists horsegpt.telemetry_daily;
drop table if exists horsegpt.telemetry_measures;

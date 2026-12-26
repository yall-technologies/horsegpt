-- Undo for migrations/20261226090400_horsegpt_ranchwatch.sql: takes out only what that file added.
drop trigger if exists ranchwatch_alerts_guard on horsegpt.ranchwatch_alerts;
drop policy if exists ranchwatch_alerts_farm_see on horsegpt.ranchwatch_alerts;
drop policy if exists ranchwatch_alerts_farm_change on horsegpt.ranchwatch_alerts;
drop table if exists horsegpt.ranchwatch_readings, horsegpt.ranchwatch_devices cascade;
alter table horsegpt.ranchwatch_alerts drop column if exists farm_id, drop column if exists device_id, drop column if exists kind, drop column if exists value, drop column if exists assigned_to, drop column if exists handled_at, drop column if exists handled_by, drop column if exists handled_note, drop column if exists updated_at;
drop function if exists horsegpt.ranch_gadget_post(text, numeric, text);
drop function if exists horsegpt.ranch_gadget_key(uuid, text);
drop function if exists horsegpt.ranch_alert_give(uuid, uuid);
drop function if exists horsegpt.ranch_alert_handle(uuid, text);
drop function if exists horsegpt.ranch_quiet_check();
drop function if exists horsegpt.ranch_reading_took();
drop function if exists horsegpt.ranch_alert_open(uuid, text, text, numeric);
drop function if exists horsegpt.ranch_can(uuid, text);
delete from core.node_sources where home_table in ('ranchwatch_devices', 'ranchwatch_readings');
delete from horsegpt.setting_definitions where key in ('ranchwatch_rows_per_day', 'ranchwatch_readings_per_day', 'ranchwatch_gadget_per_hour', 'ranchwatch_shown', 'ranchwatch_fence_volts', 'ranchwatch_tank_low_pct');
delete from horsegpt.system_settings where key in ('ranchwatch_rows_per_day', 'ranchwatch_readings_per_day', 'ranchwatch_gadget_per_hour', 'ranchwatch_shown', 'ranchwatch_fence_volts', 'ranchwatch_tank_low_pct');

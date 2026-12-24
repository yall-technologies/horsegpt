-- Undo of 20261224197000_horsegpt_barn_sensors.sql. Drops both tables with the sensors and alerts saved in them.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(j.jobid) from cron.job j where j.jobname = 'horsegpt-sensor-watch';
  end if;
end $$;
drop function if exists horsegpt.sensor_watch();
drop function if exists horsegpt.sensor_report(text, integer, jsonb);
drop function if exists horsegpt.sensor_set(uuid, text);
drop function if exists horsegpt.sensor_add(uuid, text, text);
drop function if exists horsegpt.sensor_tell(uuid, boolean, text, text, text);
drop table if exists horsegpt.barn_sensor_alerts;
drop table if exists horsegpt.barn_sensors;
delete from core.node_sources where home_table in ('barn_sensors', 'barn_sensor_alerts');
delete from horsegpt.setting_definitions where key in ('sensor_quiet_minutes', 'sensor_crew_minutes', 'sensor_battery_low_pct', 'sensor_battery_ok_pct');
delete from horsegpt.system_settings where key in ('sensor_quiet_minutes', 'sensor_crew_minutes', 'sensor_battery_low_pct', 'sensor_battery_ok_pct');

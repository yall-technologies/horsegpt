-- Undoes 20261226200000. Members' chosen quiet hours and summary times are lost; alerts ring at any hour again.
drop function if exists horsegpt._quiet_until(uuid, timestamptz);
drop function if exists horsegpt.my_alert_times();
drop function if exists horsegpt._alert_times(uuid);
drop function if exists horsegpt._known_tz(text);
drop function if exists horsegpt._setting_on(text);
drop function if exists horsegpt.today_on();
drop table if exists horsegpt.member_alert_times;
delete from core.node_sources where home_table = 'member_alert_times';
-- The Coggins months setting is shared with Horse Health. If that app put it there first, it stays.
delete from horsegpt.system_settings where key in ('daysheet_all_day_alert_hour', 'daysheet_default_alert_min', 'daysheet_default_alert_day_min', 'daysheet_alerts_max',
  'daysheet_repeat_alert_min', 'daysheet_repeat_alert_times', 'daysheet_snooze_minutes', 'daysheet_snooze_days', 'daysheet_quiet_start_on', 'daysheet_quiet_from_hour',
  'daysheet_quiet_to_hour', 'daysheet_morning_start_on', 'daysheet_morning_hour', 'daysheet_dental_months', 'daysheet_coggins_months', 'daysheet_deworm_months', 'daysheet_vaccine_months')
  and key not in (select d.key from horsegpt.setting_definitions d where d.key = 'daysheet_coggins_months' and d.app_id <> 'today-reminders');
delete from horsegpt.setting_definitions where key in ('daysheet_all_day_alert_hour', 'daysheet_default_alert_min', 'daysheet_default_alert_day_min', 'daysheet_alerts_max',
  'daysheet_repeat_alert_min', 'daysheet_repeat_alert_times', 'daysheet_snooze_minutes', 'daysheet_snooze_days', 'daysheet_quiet_start_on', 'daysheet_quiet_from_hour',
  'daysheet_quiet_to_hour', 'daysheet_morning_start_on', 'daysheet_morning_hour', 'daysheet_dental_months', 'daysheet_coggins_months', 'daysheet_deworm_months', 'daysheet_vaccine_months')
  and app_id = 'today-reminders';

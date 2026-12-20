-- Undo 20261220100000. Removes the DaySheet member read policy and the DaySheet rule rows.
drop policy if exists system_settings_daysheet_select on horsegpt.system_settings;
delete from horsegpt.system_settings where key in (
  'daysheet_due_week_days', 'daysheet_reminder_hour_min', 'daysheet_reminder_day_min', 'daysheet_reminder_week_min',
  'daysheet_horses_shown', 'daysheet_due_horizon_days', 'daysheet_calendar_ahead_days', 'daysheet_upcoming_limit',
  'daysheet_cron_batch', 'daysheet_snooze_max_days', 'daysheet_farrier_weeks', 'daysheet_farrier_soft_weeks',
  'daysheet_month_cell_cap', 'daysheet_today_horizon_days', 'daysheet_reminder_pick_limit', 'daysheet_due_list_cap'
);

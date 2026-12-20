-- DaySheet rules as data (E-4-01 / S-4-01-03). Additive and idempotent.
-- Due windows, reminder lead times, and daily/barn caps live in horsegpt.system_settings.
-- The app falls back to typed defaults when a row is missing.
-- Signed-in members may read only the daysheet_* rows. Other settings stay admin-only.
-- Undo: supabase/undo/UNDO_20261220100000_horsegpt_daysheet_rules.sql

insert into horsegpt.system_settings
  (key, value, is_public, owner_only, description, value_kind, min_value, max_value, max_length, nullable, label, category, unit) values
  ('daysheet_due_week_days', '7'::jsonb, false, false, 'How many days ahead count as this week on Today and Due soon.', 'integer', 1, 31, null, false, 'Due-soon week window', 'DaySheet', 'days'),
  ('daysheet_reminder_hour_min', '60'::jsonb, false, false, 'Minutes before a date for the hour-before reminder choice.', 'integer', 1, 1440, null, false, 'Hour-before reminder', 'DaySheet', 'minutes'),
  ('daysheet_reminder_day_min', '1440'::jsonb, false, false, 'Minutes before a date for the day-before reminder choice.', 'integer', 60, 10080, null, false, 'Day-before reminder', 'DaySheet', 'minutes'),
  ('daysheet_reminder_week_min', '10080'::jsonb, false, false, 'Minutes before a date for the week-before reminder choice.', 'integer', 1440, 43200, null, false, 'Week-before reminder', 'DaySheet', 'minutes'),
  ('daysheet_horses_shown', '12'::jsonb, false, false, 'How many horses Today lists before the See all link.', 'integer', 1, 50, null, false, 'Horses shown on Today', 'DaySheet', 'horses'),
  ('daysheet_due_horizon_days', '90'::jsonb, false, false, 'How far ahead Due soon and reminder pickers look.', 'integer', 7, 365, null, false, 'Due list horizon', 'DaySheet', 'days'),
  ('daysheet_calendar_ahead_days', '30'::jsonb, false, false, 'How many days the calendar list and phone agenda show.', 'integer', 7, 90, null, false, 'Calendar agenda days', 'DaySheet', 'days'),
  ('daysheet_upcoming_limit', '100'::jsonb, false, false, 'Cap on upcoming calendar rows used by reminder pickers.', 'integer', 10, 200, null, false, 'Upcoming dates cap', 'DaySheet', 'rows'),
  ('daysheet_cron_batch', '100'::jsonb, false, false, 'How many due email reminders the cron job sends in one run.', 'integer', 1, 500, null, false, 'Reminder email batch', 'DaySheet', 'rows'),
  ('daysheet_snooze_max_days', '60'::jsonb, false, false, 'Longest snooze a member can pick on Due soon.', 'integer', 1, 90, null, false, 'Snooze maximum', 'DaySheet', 'days'),
  ('daysheet_farrier_weeks', '8'::jsonb, false, false, 'Weeks after the last farrier visit when the next one is due.', 'integer', 4, 16, null, false, 'Farrier due weeks', 'DaySheet', 'weeks'),
  ('daysheet_farrier_soft_weeks', '6'::jsonb, false, false, 'Weeks after the last farrier visit when Due soon starts flagging it.', 'integer', 2, 12, null, false, 'Farrier soon weeks', 'DaySheet', 'weeks'),
  ('daysheet_month_cell_cap', '3'::jsonb, false, false, 'How many items a month-grid day shows before the more link.', 'integer', 1, 8, null, false, 'Month cell items', 'DaySheet', 'items'),
  ('daysheet_today_horizon_days', '30'::jsonb, false, false, 'How far ahead Today loads barn care items.', 'integer', 7, 90, null, false, 'Today horizon', 'DaySheet', 'days'),
  ('daysheet_reminder_pick_limit', '100'::jsonb, false, false, 'How many upcoming dates the Set a reminder form lists.', 'integer', 10, 200, null, false, 'Reminder date picker cap', 'DaySheet', 'rows'),
  ('daysheet_due_list_cap', '50'::jsonb, false, false, 'How many due rows Today shows in one list before the calendar link.', 'integer', 10, 200, null, false, 'Today due list cap', 'DaySheet', 'rows')
on conflict (key) do nothing;

drop policy if exists system_settings_daysheet_select on horsegpt.system_settings;
create policy system_settings_daysheet_select on horsegpt.system_settings
  for select to authenticated
  using (key like 'daysheet_%' and horsegpt.is_member());

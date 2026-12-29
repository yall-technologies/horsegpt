// horsegpt.system_settings keys of the Today app. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const TODAY_SETTINGS = {
  daysheet_all_day_alert_hour: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 23 },
  daysheet_default_alert_min: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 10_080 },
  daysheet_default_alert_day_min: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 43_200 },
  daysheet_alerts_max: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 20 },
  daysheet_repeat_alert_min: { table: S, kind: "integer", owner: "today-reminders", min: 15, max: 1440 },
  daysheet_repeat_alert_times: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 20 },
  daysheet_snooze_minutes: { table: S, kind: "text", owner: "today-reminders", maxLength: 60 },
  daysheet_snooze_days: { table: S, kind: "text", owner: "today-reminders", maxLength: 60 },
  daysheet_quiet_start_on: { table: S, kind: "text", owner: "today-reminders", maxLength: 3 },
  daysheet_quiet_from_hour: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 23 },
  daysheet_quiet_to_hour: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 23 },
  daysheet_morning_start_on: { table: S, kind: "text", owner: "today-reminders", maxLength: 3 },
  daysheet_morning_hour: { table: S, kind: "integer", owner: "today-reminders", min: 0, max: 23 },
  daysheet_dental_months: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 36 },
  daysheet_deworm_months: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 24 },
  daysheet_vaccine_months: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 36 },
  daysheet_ai_summary_on: { table: S, kind: "text", owner: "today-reminders", maxLength: 3 },
  daysheet_ai_summary_per_day: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 20 },
  daysheet_ai_summary_lines: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 8 },
  daysheet_ai_summary_items: { table: S, kind: "integer", owner: "today-reminders", min: 5, max: 60 },
  daysheet_ai_summary_min_items: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 20 },
  daysheet_ai_summary_rest_minutes: { table: S, kind: "integer", owner: "today-reminders", min: 1, max: 1440 },
  daysheet_reminder_types: { table: S, kind: "text", owner: "today-reminders", maxLength: 2000 },
} as const satisfies Record<string, PolicySpec>;

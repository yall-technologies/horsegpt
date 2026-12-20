// Typed DaySheet rule defaults. Live values live in horsegpt.system_settings; a missing or out-of-bounds
// row falls back to the matching default so Today, Reminders and Calendar keep working.
export type DaysheetRules = {
  dueWeekDays: number;
  reminderHourMinutes: number;
  reminderDayMinutes: number;
  reminderWeekMinutes: number;
  horsesShown: number;
  dueHorizonDays: number;
  calendarAheadDays: number;
  upcomingLimit: number;
  cronBatch: number;
  snoozeMaxDays: number;
  farrierWeeks: number;
  farrierSoftWeeks: number;
  monthCellCap: number;
  todayHorizonDays: number;
  reminderPickLimit: number;
  dueListCap: number;
};

const DUE_WEEK_DAYS = 7;
const REMINDER_HOUR_MINUTES = 60;
const REMINDER_DAY_MINUTES = 1440;
const REMINDER_WEEK_MINUTES = 10080;
const HORSES_SHOWN = 12;
const DUE_HORIZON_DAYS = 90;
const CALENDAR_AHEAD_DAYS = 30;
const UPCOMING_LIMIT = 100;
const CRON_BATCH = 100;
const SNOOZE_MAX_DAYS = 60;
const FARRIER_WEEKS = 8;
const FARRIER_SOFT_WEEKS = 6;
const MONTH_CELL_CAP = 3;
const TODAY_HORIZON_DAYS = 30;
const REMINDER_PICK_LIMIT = 100;
const DUE_LIST_CAP = 50;

const WEEK_DAYS_MIN = 1;
const WEEK_DAYS_MAX = 31;
const HOUR_MIN = 1;
const HOUR_MAX = 1440;
const DAY_MIN = 60;
const DAY_MAX = 10080;
const WEEK_MIN = 1440;
const WEEK_MAX = 43200;
const HORSES_MIN = 1;
const HORSES_MAX = 50;
const HORIZON_MIN = 7;
const DUE_HORIZON_MAX = 365;
const CAL_AHEAD_MIN = 7;
const CAL_AHEAD_MAX = 90;
const LIMIT_MIN = 10;
const LIMIT_MAX = 200;
const CRON_MIN = 1;
const CRON_MAX = 500;
const SNOOZE_MIN = 1;
const SNOOZE_MAX = 90;
const FARRIER_WEEKS_MIN = 4;
const FARRIER_WEEKS_MAX = 16;
const FARRIER_SOFT_MIN = 2;
const FARRIER_SOFT_MAX = 12;
const CELL_MIN = 1;
const CELL_MAX = 8;
const TODAY_HORIZON_MIN = 7;
const TODAY_HORIZON_MAX = 90;

export const DAYSHEET_DEFAULTS: DaysheetRules = {
  dueWeekDays: DUE_WEEK_DAYS,
  reminderHourMinutes: REMINDER_HOUR_MINUTES,
  reminderDayMinutes: REMINDER_DAY_MINUTES,
  reminderWeekMinutes: REMINDER_WEEK_MINUTES,
  horsesShown: HORSES_SHOWN,
  dueHorizonDays: DUE_HORIZON_DAYS,
  calendarAheadDays: CALENDAR_AHEAD_DAYS,
  upcomingLimit: UPCOMING_LIMIT,
  cronBatch: CRON_BATCH,
  snoozeMaxDays: SNOOZE_MAX_DAYS,
  farrierWeeks: FARRIER_WEEKS,
  farrierSoftWeeks: FARRIER_SOFT_WEEKS,
  monthCellCap: MONTH_CELL_CAP,
  todayHorizonDays: TODAY_HORIZON_DAYS,
  reminderPickLimit: REMINDER_PICK_LIMIT,
  dueListCap: DUE_LIST_CAP,
};

export const DAYSHEET_BOUNDS: { [K in keyof DaysheetRules]: { min: number; max: number; key: string } } = {
  dueWeekDays: { min: WEEK_DAYS_MIN, max: WEEK_DAYS_MAX, key: "daysheet_due_week_days" },
  reminderHourMinutes: { min: HOUR_MIN, max: HOUR_MAX, key: "daysheet_reminder_hour_min" },
  reminderDayMinutes: { min: DAY_MIN, max: DAY_MAX, key: "daysheet_reminder_day_min" },
  reminderWeekMinutes: { min: WEEK_MIN, max: WEEK_MAX, key: "daysheet_reminder_week_min" },
  horsesShown: { min: HORSES_MIN, max: HORSES_MAX, key: "daysheet_horses_shown" },
  dueHorizonDays: { min: HORIZON_MIN, max: DUE_HORIZON_MAX, key: "daysheet_due_horizon_days" },
  calendarAheadDays: { min: CAL_AHEAD_MIN, max: CAL_AHEAD_MAX, key: "daysheet_calendar_ahead_days" },
  upcomingLimit: { min: LIMIT_MIN, max: LIMIT_MAX, key: "daysheet_upcoming_limit" },
  cronBatch: { min: CRON_MIN, max: CRON_MAX, key: "daysheet_cron_batch" },
  snoozeMaxDays: { min: SNOOZE_MIN, max: SNOOZE_MAX, key: "daysheet_snooze_max_days" },
  farrierWeeks: { min: FARRIER_WEEKS_MIN, max: FARRIER_WEEKS_MAX, key: "daysheet_farrier_weeks" },
  farrierSoftWeeks: { min: FARRIER_SOFT_MIN, max: FARRIER_SOFT_MAX, key: "daysheet_farrier_soft_weeks" },
  monthCellCap: { min: CELL_MIN, max: CELL_MAX, key: "daysheet_month_cell_cap" },
  todayHorizonDays: { min: TODAY_HORIZON_MIN, max: TODAY_HORIZON_MAX, key: "daysheet_today_horizon_days" },
  reminderPickLimit: { min: LIMIT_MIN, max: LIMIT_MAX, key: "daysheet_reminder_pick_limit" },
  dueListCap: { min: LIMIT_MIN, max: LIMIT_MAX, key: "daysheet_due_list_cap" },
};

export const DAYSHEET_SETTING_KEYS = Object.values(DAYSHEET_BOUNDS).map((b) => b.key);

const RULE_KEYS = Object.keys(DAYSHEET_DEFAULTS) as (keyof DaysheetRules)[];

function asInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Math.trunc(Number(value));
  return null;
}

/** Merge database rows onto the typed defaults. Missing, non-numeric or out-of-bounds values keep the default. */
export function mergeDaysheetRules(rows: readonly { key: string; value: unknown }[]): DaysheetRules {
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  const out = { ...DAYSHEET_DEFAULTS };
  for (const field of RULE_KEYS) {
    const bound = DAYSHEET_BOUNDS[field];
    const n = asInt(byKey.get(bound.key));
    if (n == null || n < bound.min || n > bound.max) continue;
    out[field] = n;
  }
  if (out.farrierSoftWeeks > out.farrierWeeks) out.farrierSoftWeeks = DAYSHEET_DEFAULTS.farrierSoftWeeks;
  return out;
}

export function reminderLeadMinutes(when: string, rules: DaysheetRules = DAYSHEET_DEFAULTS): number[] | null {
  if (when === "hour") return [rules.reminderHourMinutes];
  if (when === "day") return [rules.reminderDayMinutes];
  if (when === "week") return [rules.reminderWeekMinutes];
  if (when === "both") return [rules.reminderWeekMinutes, rules.reminderDayMinutes];
  if (when === "") return [];
  return null;
}

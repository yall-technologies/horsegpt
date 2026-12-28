import type { PolicySpec } from "./types";

const S = "system_settings" as const;

// The support desk, suggestions, looking at an account and the evening report (change files 20261228000000 to 20261228000900).
export const ADMIN_SUPPORT_SETTINGS = {
  maintenance_note: { table: S, kind: "text", owner: "admin-support", maxLength: 400 },
  support_first_reply_days: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 30 },
  support_solve_days: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 90 },
  support_quiet_close_days: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 365 },
  support_rating_days: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 365 },
  suggestions_per_day: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 500 },
  view_as_minutes: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 30 },
  legal_answer_hours: { table: S, kind: "integer", owner: "admin-support", min: 1, max: 720 },
  evening_report_hour: { table: S, kind: "integer", owner: "admin-support", min: 0, max: 23 },
  staff_time_zone: { table: S, kind: "text", owner: "admin-support", maxLength: 60 },
} as const satisfies Record<string, PolicySpec>;

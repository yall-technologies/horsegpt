// horsegpt.system_settings keys of the Horse Health app. Bounds match each row's min/max; the row wins live.
import type { PolicySpec } from "./types";

const S = "system_settings" as const;

export const HORSE_HEALTH_SETTINGS = {
  health_due_vaccine_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_due_coggins_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_due_farrier_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_due_deworm_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_due_dental_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_due_other_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  horse_paper_soon_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_paper_last_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_certificate_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 365 },
  health_passport_months: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 24 },
  health_rule_stale_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 1000 },
  health_egg_low: { table: S, kind: "integer", owner: "horse-health", min: 0, max: 5000 },
  health_egg_high: { table: S, kind: "integer", owner: "horse-health", min: 0, max: 10000 },
  health_egg_recheck_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 90 },
  health_egg_less_percent: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 100 },
  health_refill_doses: { table: S, kind: "integer", owner: "horse-health", min: 0, max: 100 },
  health_stages_max: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 10 },
  health_share_hours: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 8760 },
  health_shares_max: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 500 },
  health_share_notes_max: { table: S, kind: "integer", owner: "horse-health", min: 0, max: 100 },
  health_asks_per_day: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 500 },
  health_watch_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 90 },
  health_watch_checks: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 6 },
  health_alert_miles: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 3000 },
  health_alert_days: { table: S, kind: "integer", owner: "horse-health", min: 1, max: 730 },
  health_records_shown: { table: S, kind: "integer", owner: "horse-health", min: 10, max: 500 },
  health_share_choices: { table: S, kind: "text", owner: "horse-health", maxLength: 200 },
  health_access_choices: { table: S, kind: "text", owner: "horse-health", maxLength: 200 },
} as const satisfies Record<string, PolicySpec>;

import "server-only";
import { cache } from "react";
import { liveNumbers, liveText } from "@core/policy/live";
import { numberList } from "@/lib/number-list";

const KEYS = [
  "health_due_vaccine_days", "health_due_coggins_days", "health_due_farrier_days", "health_due_deworm_days", "health_due_dental_days", "health_due_other_days",
  "horse_paper_soon_days", "health_paper_last_days", "daysheet_coggins_months", "health_certificate_days", "health_passport_months", "health_rule_stale_days",
  "health_egg_low", "health_egg_high", "health_egg_recheck_days", "health_egg_less_percent", "health_refill_doses", "health_stages_max", "health_share_hours",
  "health_watch_days", "health_watch_checks", "health_alert_miles", "health_alert_days", "health_records_shown",
] as const;

/** Every number Horse Health goes by, as Admin set it. */
export const healthNumbers = cache(() => liveNumbers(KEYS));
export type HealthNumbers = Awaited<ReturnType<typeof healthNumbers>>;

/** How long a link can last, in hours, and how long access can last, in days. */
export const shareHours = cache(async () => numberList(await liveText("health_share_choices")));
export const accessDays = cache(async () => numberList(await liveText("health_access_choices")));

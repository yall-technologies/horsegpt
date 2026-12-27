import "server-only";
import { liveNumbers } from "@core/policy/live";

/** The numbers an admin sets for HayField, under short names. */
export async function loadRules() {
  const v = await liveNumbers(["hayfield_rest_days", "hayfield_grass_lb_inch", "hayfield_grass_leave_in", "hayfield_grass_use_pct", "hayfield_intake_pct", "hayfield_horse_lb",
    "hayfield_wind_low", "hayfield_wind_high", "hayfield_dry_days", "hayfield_rain_pct", "hayfield_bale_wet_pct"]);
  return {
    restDays: v.hayfield_rest_days, wetPct: v.hayfield_bale_wet_pct,
    grass: { lbInch: v.hayfield_grass_lb_inch, leaveIn: v.hayfield_grass_leave_in, usePct: v.hayfield_grass_use_pct, intakePct: v.hayfield_intake_pct, horseLb: v.hayfield_horse_lb },
    work: { windLow: v.hayfield_wind_low, windHigh: v.hayfield_wind_high, dryDays: v.hayfield_dry_days, rainPct: v.hayfield_rain_pct },
  };
}

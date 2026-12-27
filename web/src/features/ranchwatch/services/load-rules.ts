import "server-only";
import { liveNumbers } from "@core/policy/live";

/** The numbers an admin sets for RanchWatch, under short names. */
export async function loadRules() {
  const v = await liveNumbers(["ranchwatch_shown", "ranchwatch_fence_volts", "ranchwatch_tank_low_pct"]);
  return { shown: v.ranchwatch_shown, fenceVolts: v.ranchwatch_fence_volts, tankLowPct: v.ranchwatch_tank_low_pct };
}

import { M_PER_MILE, type Units } from "./ride-words.ts";
import { M_PER_KM } from "./measures.ts";

const HALF_MILE_M = 805;
const MILE_M = 1609;
const TWO_MILES_M = 3219;
const KM_M = 1000;
const TWO_KM_M = 2000;
const FIVE_KM_M = 5000;
const FEET_PER_M = 3.28084;
const FEET_ROUND = 10;
const ZONE_SMALL_M = 100;
const ZONE_NEAR_M = 200;
const ZONE_HALF_KM_M = 500;
const ZONE_KM_M = 1000;
const ZONE_WIDE_M = 2000;

/** How often a spoken update can come, in metres (what is stored), for each kind of units. */
export const spokenChoices = (u: Units): readonly { m: number; label: string }[] => u === "metric"
  ? [{ m: KM_M, label: "Every 1 km" }, { m: TWO_KM_M, label: "Every 2 km" }, { m: FIVE_KM_M, label: "Every 5 km" }]
  : [{ m: HALF_MILE_M, label: "Every half mile" }, { m: MILE_M, label: "Every mile" }, { m: TWO_MILES_M, label: "Every 2 miles" }];
/** The offered choice closest to what is stored (it may have been picked in other units). */
export const nearestChoice = (m: number, choices: readonly { m: number }[]) =>
  choices.reduce((best, c) => (Math.abs(c.m - m) < Math.abs(best - m) ? c.m : best), choices[0]?.m ?? m);

export const ZONE_CHOICES_M: readonly number[] = [ZONE_SMALL_M, ZONE_NEAR_M, ZONE_HALF_KM_M, ZONE_KM_M, ZONE_WIDE_M];
/** A hidden-zone size: short ones in feet or metres, long ones in miles or km. */
export function zoneWords(m: number, u: Units): string {
  if (u === "metric") return m < M_PER_KM ? `${m} m` : `${+(m / M_PER_KM).toFixed(1)} km`;
  return m < ZONE_HALF_KM_M ? `${Math.round((m * FEET_PER_M) / FEET_ROUND) * FEET_ROUND} ft` : `${(m / M_PER_MILE).toFixed(2)} mi`;
}

import { addDays } from "../../../../lib/care-dates.ts";

/** Days in a row with a chore done, ending today or yesterday. */
export function streak(days: readonly string[], today: string): number {
  const did = new Set(days);
  let day = did.has(today) ? today : addDays(today, -1), n = 0;
  while (did.has(day)) { n += 1; day = addDays(day, -1); }
  return n;
}

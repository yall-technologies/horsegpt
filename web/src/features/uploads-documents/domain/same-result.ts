import { type ExistingResult, type PlacingRead, cents } from "./extract-core-shared.ts";
import { isoDate } from "./iso-date.ts";
import { MS_PER_DAY } from "../../../core/config/units.ts";

// A placing from a report that is already in our results (same day and same money) is not added twice.
export function sameResult(p: PlacingRead, r: ExistingResult): boolean {
  const d = isoDate(p.date);
  if (!d || !r.date || p.money == null || r.money == null) return false;
  const days = Math.abs(Date.parse(d) - Date.parse(r.date)) / MS_PER_DAY;
  return days <= 1 && cents(p.money) === cents(r.money);
}

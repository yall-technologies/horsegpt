import { ExistingResult, PlacingRead, cents } from "./extract-core-shared";
import { isoDate } from "./iso-date";
import { money } from "./money";

// A placing from a report that is already in our results (same day and same money) is not added twice.
export function sameResult(p: PlacingRead, r: ExistingResult): boolean {
  const d = isoDate(p.date);
  if (!d || !r.date || p.money == null || r.money == null) return false;
  const days = Math.abs(Date.parse(d) - Date.parse(r.date)) / 86_400_000;
  return days <= 1 && cents(p.money) === cents(r.money);
}

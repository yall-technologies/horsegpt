import { addDays, daysBetween } from "../../../../lib/care-dates.ts";

const ES = { day: ["día", "días"], month: ["mes", "meses"], year: ["año", "años"] } as const;
const YEAR = 365.25, MONTH = 30.44, MONTHS_SHOWN = 24;
/** "3 years old" or "7 months old", counted to the day the pet passed on when there is one. */
export function ageWords(born: string | null, today: string, lang: "en" | "es" = "en"): string | null {
  if (!born || born > today) return null;
  const days = daysBetween(born, today), months = Math.floor(days / MONTH), [n, unit] = months < 1 ? [days, "day"] as const : months < MONTHS_SHOWN ? [months, "month"] as const : [Math.floor(days / YEAR), "year"] as const;
  return lang === "es" ? `${n} ${n === 1 ? ES[unit][0] : ES[unit][1]}` : `${n} ${unit}${n === 1 ? "" : "s"} old`;
}
/** The next due day: the one typed, or counted from the day it was done. */
export const nextDue = (typed: string | null, done: string | null, every: number | null): string | null => typed ?? (done && every ? addDays(done, every) : null);

type Lost = { lost_at: string | null; found_at: string | null };
export const isLost = (p: Lost): boolean => p.lost_at !== null && p.found_at === null;
/** Where a sit stands on a day. */
export const sitState = (s: { starts_on: string; ends_on: string; stopped_at: string | null }, today: string): "stopped" | "over" | "later" | "now" =>
  (s.stopped_at ? "stopped" : s.ends_on < today ? "over" : s.starts_on > today ? "later" : "now");

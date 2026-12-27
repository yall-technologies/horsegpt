import { addDays, daysBetween } from "../../../../lib/care-dates.ts";

const YEAR = 365.25, MONTH = 30.44, MONTHS_SHOWN = 24;
/** "3 years old" or "7 months old", counted to the day the pet passed on when there is one. */
export function ageWords(born: string | null, today: string): string | null {
  if (!born || born > today) return null;
  const days = daysBetween(born, today), months = Math.floor(days / MONTH);
  if (months < 1) return days === 1 ? "1 day old" : `${days} days old`;
  if (months < MONTHS_SHOWN) return months === 1 ? "1 month old" : `${months} months old`;
  return `${Math.floor(days / YEAR)} years old`;
}
/** The next due day: the one typed, or counted from the day it was done. */
export const nextDue = (typed: string | null, done: string | null, every: number | null): string | null => typed ?? (done && every ? addDays(done, every) : null);

type Lost = { lost_at: string | null; found_at: string | null };
export const isLost = (p: Lost): boolean => p.lost_at !== null && p.found_at === null;
/** Where a sit stands on a day. */
export const sitState = (s: { starts_on: string; ends_on: string; stopped_at: string | null }, today: string): "stopped" | "over" | "later" | "now" =>
  (s.stopped_at ? "stopped" : s.ends_on < today ? "over" : s.starts_on > today ? "later" : "now");

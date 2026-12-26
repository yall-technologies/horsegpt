import { DEFAULT_TZ, fmtDay, timeIn, ymdIn } from "@/lib/care-dates";

/** "Dec 26, 2026, 7:00 AM" for admin lists. */
export function whenWords(at: string): string {
  return `${fmtDay(ymdIn(at, DEFAULT_TZ))}, ${timeIn(at, DEFAULT_TZ)}`;
}

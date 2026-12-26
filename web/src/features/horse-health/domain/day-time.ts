import { longDate, timeIn, ymdIn } from "../../../../lib/care-dates.ts";

/** A moment as "Dec 26, 2026, 9:15 AM" where the member is. */
export const dayTimeWords = (iso: string, tz: string) => `${longDate(ymdIn(iso, tz))}, ${timeIn(iso, tz)}`;

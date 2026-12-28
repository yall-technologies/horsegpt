import { longDate, ymdIn } from "@/lib/care-dates";

/** A saved moment as a day, on the member's own clock. */
export const dayOf = (iso: string, tz: string): string => longDate(ymdIn(iso, tz));

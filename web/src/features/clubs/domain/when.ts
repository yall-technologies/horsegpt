import { dayTitle, timeIn, ymdIn } from "@/lib/care-dates";

/** "Saturday, June 6, 7:00 PM" on the member's own clock. */
export const whenText = (iso: string, tz: string): string => `${dayTitle(ymdIn(iso, tz))}, ${timeIn(iso, tz)}`;
/** A saved moment as a time box wants it: 19:00. */
export const clockIn = (iso: string, tz: string): string => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

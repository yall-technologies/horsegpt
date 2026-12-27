import { dayShort, timeIn, ymdIn } from "@/lib/care-dates";
/** "Tue, Jan 5 at 2:00 PM", in the member's own time zone. */
export const meetWords = (at: string, tz: string) => `${dayShort(ymdIn(at, tz))} at ${timeIn(at, tz)}`;
/** "07:30", as a time box holds it. */
export const clockIn = (at: string, tz: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(at));

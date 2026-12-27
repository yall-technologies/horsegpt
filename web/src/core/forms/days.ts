// Delivery days. 0 is Sunday, the same as the database.
export const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const DAY_MS = 86_400_000;
const DAY_LETTERS = 10;

export const addDay = (day: string, by: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + by * DAY_MS).toISOString().slice(0, DAY_LETTERS);
export const weekday = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay();
/** The next days a store goes to an area, from today on. An area with no days set can be any day. */
export function nextDays(days: readonly number[], today: string, ahead: number): string[] {
  return Array.from({ length: ahead }, (_, i) => addDay(today, i)).filter((d) => !days.length || days.includes(weekday(d)));
}
/** Today where the reader lives or where the database is, whichever is later, so a day it offers is never already over. */
export const firstDay = (readerToday: string, now: Date): string => { const utc = now.toISOString().slice(0, DAY_LETTERS); return utc > readerToday ? utc : readerToday; };
/** "Mon, Jan 5" */
export const dayWords = (day: string): string => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

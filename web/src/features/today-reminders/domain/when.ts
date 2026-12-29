// Pure date helpers for one calendar item: keep its clock time when the day changes, and find the first day a weekly plan falls on.
import { addDays, daysBetween, weekday, ymdIn, zonedToUtc } from "../../../../lib/care-dates.ts";

const DAYS_IN_WEEK = 7;

/** "07:30" on the member's clock. */
export function clockIn(iso: string, tz: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/** The same clock time on another day, right across a clock change. All-day items keep the plain day. */
export const sameTimeOn = (iso: string | null, toYmd: string, tz: string, allDay: boolean) => zonedToUtc(toYmd, allDay || !iso ? null : clockIn(iso, tz), tz);

/** The first day on or after `ymd` that is one of `days` (0 is Sunday). No days: `ymd` itself. */
export function firstOn(ymd: string, days: number[]): string {
  if (!days.length) return ymd;
  for (let i = 0; i < DAYS_IN_WEEK; i++) {
    const d = addDays(ymd, i);
    if (days.includes(weekday(d))) return d;
  }
  return ymd;
}

/** Order for a list of days: the member's day first, then all-day items, then the real moment. UTC clock times would put 11 PM above 7 AM. */
export function byDayThenTime(x: { on: string; allDay: boolean; startsAt: string }, y: { on: string; allDay: boolean; startsAt: string }): number {
  if (x.on !== y.on) return x.on < y.on ? -1 : 1;
  if (x.allDay !== y.allDay) return x.allDay ? -1 : 1;
  return Date.parse(x.startsAt) - Date.parse(y.startsAt);
}

/** The last calendar day an item touches: its start day when it has no end, or ends at midnight the next day. */
export function lastDay(startsAt: string, endsAt: string | null, tz: string): string {
  const start = ymdIn(startsAt, tz);
  if (!endsAt || endsAt <= startsAt) return start;
  const end = ymdIn(new Date(Date.parse(endsAt) - 1), tz);
  return end < start ? start : end;
}

/** "Every date" changed on one of its days: the plan keeps its own first day, moved by as many days as the member moved this one. */
export function onSeriesStart(v: { startsAt: string; endsAt: string | null; allDay: boolean; date: string }, shownAt: string, seriesStart: string, tz: string): { startsAt: string; endsAt: string | null } {
  const first = addDays(ymdIn(seriesStart, tz), daysBetween(ymdIn(shownAt, tz), v.date));
  const startsAt = sameTimeOn(v.startsAt, first, tz, v.allDay);
  const endsAt = v.endsAt && sameTimeOn(v.endsAt, addDays(first, daysBetween(v.date, ymdIn(v.endsAt, tz))), tz, v.allDay);
  return { startsAt, endsAt };
}

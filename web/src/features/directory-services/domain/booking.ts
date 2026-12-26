const HOUR_MS = 3_600_000;
/** A member can move a booking until the pro's cancel time starts. The database checks it again. */
export const canMove = (b: { starts_at: string; status: string }, cancelHours: number, now = Date.now()): boolean =>
  (b.status === "requested" || b.status === "confirmed") && new Date(b.starts_at).getTime() > now + cancelHours * HOUR_MS;

const hours = (n: number): string => `${n} ${n === 1 ? "hour" : "hours"}`;
/** The rules a member should know before booking, in plain words. */
export function ruleLines(r: { yes_at_once: boolean; notice_hours: number; cancel_hours: number }): string[] {
  return [
    r.yes_at_once ? "Booked as soon as you pick a time." : "They say yes or no to each request.",
    r.notice_hours > 0 ? `Book at least ${hours(r.notice_hours)} ahead.` : "",
    r.cancel_hours > 0 ? `Cancel or move it at least ${hours(r.cancel_hours)} before. After that it counts as late.` : "",
  ].filter(Boolean);
}

const [DAY_MS, DATE_CHARS] = [86_400_000, 10];
// Feb 30 rolls over to March when it is read, so a real day is one that comes back unchanged.
const realDay = (v: string): boolean => { const t = Date.parse(v); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, DATE_CHARS) === v; };
/** A day from the address bar, or nothing when it isn't one. */
export const dayOrNone = (v: string | undefined): string | undefined => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) && realDay(v) ? v : undefined);
/** The first day after the ones on screen, or null once that is past what the pro lets people book. */
export function laterDay(from: string | undefined, shown: number, aheadDays: number, now = Date.now()): string | null {
  const next = (from ? Date.parse(from) : now) + shown * DAY_MS;
  return next < now + aheadDays * DAY_MS ? new Date(next).toISOString().slice(0, DATE_CHARS) : null;
}

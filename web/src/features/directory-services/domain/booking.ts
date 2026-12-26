const HOUR_MS = 3_600_000;
/** A member can move a booking until the pro's cancel time starts. The database checks it again. */
export const canMove = (b: { starts_at: string; status: string }, cancelHours: number, now = Date.now()): boolean =>
  (b.status === "requested" || b.status === "confirmed") && new Date(b.starts_at).getTime() > now + cancelHours * HOUR_MS;

/** The rules a member should know before booking, in plain words. */
export function ruleLines(r: { yes_at_once: boolean; notice_hours: number; cancel_hours: number }): string[] {
  return [
    r.yes_at_once ? "Booked as soon as you pick a time." : "They say yes or no to each request.",
    r.notice_hours > 0 ? `Book at least ${r.notice_hours} hours ahead.` : "",
    r.cancel_hours > 0 ? `Cancel or move it at least ${r.cancel_hours} hours before. After that it counts as late.` : "",
  ].filter(Boolean);
}

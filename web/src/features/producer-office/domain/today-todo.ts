// What one event needs from the office today, as short lines that each point at the right screen.
export type TodayRow = {
  event_id: string; event_name: string; slug: string; starts_on: string; status: string; closes_at: string | null;
  entries: number; new_entries: number; scratched: number; waiting: number; not_checked_in: number;
  taken_cents: number | string; due_cents: number | string; classes_to_draw: number; classes_to_close: number;
  sponsor_asks: number; spots_open: number; unpaid_people: number;
};
export type Todo = { count?: number; cents?: number; words: string; to: string };
export type Countdown = { words: string; days?: number; unit?: string };

const DAY_MS = 86_400_000;
/** Check-in only matters from this many days before the first day. */
const CHECKIN_DAYS_AHEAD = 1;

/** Whole days from one YYYY-MM-DD to another. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

const unit = (n: number) => (n === 1 ? "day" : "days");
export function startsIn(today: string, startsOn: string): Countdown {
  const days = daysBetween(today, startsOn);
  if (days > 0) return { words: "Starts in", days, unit: unit(days) };
  return { words: days === 0 ? "Starts today" : "Already started" };
}
/** closesOn is the closing day in the office's time zone; null when there's none or it has passed. */
export function closesIn(today: string, closesOn: string | null): Countdown | null {
  if (!closesOn) return null;
  const days = daysBetween(today, closesOn);
  if (days < 0) return null;
  return days === 0 ? { words: "Entries close today" } : { words: "Entries close in", days, unit: unit(days) };
}

export function todos(r: TodayRow, today: string): Todo[] {
  const out: Todo[] = [];
  const add = (n: number, one: string, many: string, to: string) => { if (n > 0) out.push({ count: n, words: n === 1 ? one : many, to }); };
  add(r.waiting, "entry waiting on the office", "entries waiting on the office", "?tab=entries");
  if (daysBetween(today, r.starts_on) <= CHECKIN_DAYS_AHEAD) add(r.not_checked_in, "entry not checked in", "entries not checked in", "/checkin");
  add(r.classes_to_draw, "class to draw", "classes to draw", "?tab=draw");
  add(r.classes_to_close, "class to close", "classes to close", "?tab=scoring");
  const owed = Number(r.due_cents) - Number(r.taken_cents);
  if (owed > 0) out.push({ cents: owed, words: "still to collect", to: "?tab=money" });
  add(r.unpaid_people, "person still to pay", "people still to pay", "?tab=money");
  add(r.sponsor_asks, "sponsor request waiting", "sponsor requests waiting", "?tab=sponsors");
  add(r.spots_open, "sponsor spot open", "sponsor spots open", "?tab=sponsors");
  return out;
}

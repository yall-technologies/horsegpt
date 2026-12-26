import { mondayOf, ymdAdd } from "./ride-words.ts";
import { DAYS_PER_WEEK } from "./measures.ts";

// Streaks worked out from the log.

export type LogLite = { on_date: string; kind: string; minutes: number | null; distance_m: number | null; run_time_ms: number | null; source?: string | null };
export const counts = (l: LogLite) => l.kind !== "rest";

/** Days in a row with a session, ending today (or yesterday, so the streak isn't lost before today's ride). */
export function dayStreak(logs: LogLite[], today: string): number {
  const days = new Set(logs.filter(counts).map((l) => l.on_date));
  let d = days.has(today) ? today : ymdAdd(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = ymdAdd(d, -1); }
  return n;
}
/** Weeks in a row (Monday to Sunday) with at least one session, ending this week or last week. */
export function weekStreak(logs: LogLite[], today: string): number {
  const weeks = new Set(logs.filter(counts).map((l) => mondayOf(l.on_date)));
  let w = mondayOf(today);
  if (!weeks.has(w)) w = ymdAdd(w, -DAYS_PER_WEEK);
  let n = 0;
  while (weeks.has(w)) { n++; w = ymdAdd(w, -DAYS_PER_WEEK); }
  return n;
}
/** Longest run of days in a row, ever. */
export function bestDayStreak(logs: LogLite[]): number {
  const days = [...new Set(logs.filter(counts).map((l) => l.on_date))].sort();
  let best = 0, run = 0, prev = "";
  for (const d of days) { run = prev && ymdAdd(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

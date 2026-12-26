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

/**
 * Streaks that survive rest days: a run of calendar days where every 7 days in a row hold at most
 * `restDays` days without a session. A run starts on a day with a session. `current` is the run that
 * reaches `end` (0 when it has broken), `best` the longest run up to then.
 */
function restRuns(logs: LogLite[], end: string, restDays: number): { current: number; best: number } {
  const days = new Set(logs.filter(counts).map((l) => l.on_date).filter((d) => d <= end));
  const first = [...days].sort()[0];
  if (!first) return { current: 0, best: 0 };
  const hit: boolean[] = [];
  for (let d = first; d <= end; d = ymdAdd(d, 1)) hit.push(days.has(d));
  let start = 0, best = 0, current = 0;
  for (let i = 0; i < hit.length; i++) {
    const missed = () => hit.slice(Math.max(start, i - DAYS_PER_WEEK + 1), i + 1).filter((h) => !h).length;
    while (start <= i && missed() > restDays) start++;
    while (start <= i && !hit[start]) start++;
    current = i - start + 1;
    best = Math.max(best, current);
  }
  return { current, best };
}
/** Today only counts once there is a session, so the streak isn't lost before today's ride. */
const streakEnd = (logs: LogLite[], today: string) => (logs.some((l) => counts(l) && l.on_date === today) ? today : ymdAdd(today, -1));

/** Current streak in days, rest days allowed. */
export const restStreak = (logs: LogLite[], today: string, restDays: number) => restRuns(logs, streakEnd(logs, today), restDays).current;
/** Longest such streak ever. */
export const bestRestStreak = (logs: LogLite[], today: string, restDays: number) => restRuns(logs, streakEnd(logs, today), restDays).best;

/** The rule in one line, for the screen. */
export function restLine(restDays: number): string {
  if (restDays <= 0) return "A day without a session starts your streak over.";
  if (restDays >= DAYS_PER_WEEK) return "Days off never end your streak.";
  return `You can take up to ${restDays} ${restDays === 1 ? "day" : "days"} off in any 7 and keep your streak.`;
}

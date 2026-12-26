import { RUN_DECIMALS, distWords, mondayOf, type Units } from "./ride-words.ts";
import { counts, type LogLite } from "./streaks.ts";
import { MS_PER_SECOND } from "../../../core/config/units.ts";

const ALMOST_PCT = 99;
const MONTH_CHARS = 7;

export const GOAL_KINDS = [
  ["rides_per_week", "Rides a week", "rides"],
  ["minutes_per_week", "Minutes in the saddle a week", "minutes"],
  ["run_time", "Beat a run time", "seconds"],
  ["distance_month", "Distance a month", "distance"],
  ["custom", "I'll mark it done myself", ""],
] as const;
export type GoalKind = (typeof GOAL_KINDS)[number][0];
export const isGoalKind = (k: string): k is GoalKind => GOAL_KINDS.some((g) => g[0] === k);

export type GoalLite = { kind: GoalKind; target: number | null; animal_id: string | null; starts_on: string; done_at: string | null };
export type LogForGoal = LogLite & { animal_id: string | null };
export type Progress = { have: number; target: number; pct: number; met: boolean; words: string };

/**
 * Progress toward a goal. Targets are stored as: rides (count), minutes, run time in seconds,
 * distance in metres. Weekly goals count this week (Monday to Sunday), distance counts this month.
 */
export function goalProgress(g: GoalLite, logs: LogForGoal[], today: string, u: Units = "us"): Progress | null {
  const t = Number(g.target ?? 0);
  if (g.kind === "custom" || !(t > 0)) return null;
  const mine = logs.filter((l) => counts(l) && (!g.animal_id || l.animal_id === g.animal_id) && l.on_date >= g.starts_on && l.on_date <= today);
  const week = mine.filter((l) => l.on_date >= mondayOf(today));
  const pct = (have: number) => Math.max(0, Math.min(100, Math.round((have / t) * 100)));
  if (g.kind === "rides_per_week") {
    const have = week.filter((l) => l.kind !== "fitness").length;
    return { have, target: t, pct: pct(have), met: have >= t, words: `${have} of ${t} this week` };
  }
  if (g.kind === "minutes_per_week") {
    const have = week.reduce((s, l) => s + (l.minutes ?? 0), 0);
    return { have, target: t, pct: pct(have), met: have >= t, words: `${have} of ${t} minutes this week` };
  }
  if (g.kind === "distance_month") {
    const have = mine.filter((l) => l.on_date.slice(0, MONTH_CHARS) === today.slice(0, MONTH_CHARS)).reduce((s, l) => s + Number(l.distance_m ?? 0), 0);
    return { have, target: t, pct: pct(have), met: have >= t, words: `${distWords(have, u)} of ${distWords(t, u)} this month` };
  }
  // run_time: lower is better. Progress is how close the best run is to the target.
  const runs = mine.map((l) => l.run_time_ms).filter((v): v is number => v != null && v > 0);
  if (!runs.length) return { have: 0, target: t, pct: 0, met: false, words: `No timed runs yet. Target ${t.toFixed(RUN_DECIMALS)} s` };
  const best = Math.min(...runs) / MS_PER_SECOND;
  const met = best <= t;
  return { have: best, target: t, pct: met ? 100 : Math.max(0, Math.min(ALMOST_PCT, Math.round((t / best) * 100))), met, words: `Best ${best.toFixed(RUN_DECIMALS)} s, target ${t.toFixed(RUN_DECIMALS)} s` };
}

import type { Pattern, PatternSize, RunDetail, RunMark } from "./run-types";
import { need } from "../../../core/data/need.ts";
import { TIME_DECIMALS } from "./units.ts";

const TURNS_MOST = 9;
// The numbers on a run's scorecard. Pure math, unit-tested. Every distance is the straight line between two turns of the measured
// pattern, so a speed here is a lowest speed: the horse always runs farther than the straight line.

const FEET_PER_MILE = 5280;
const MS_PER_HOUR = 3_600_000;
const MS_PER_SECOND = 1000;
export const mph = (feet: number, ms: number) => (feet / FEET_PER_MILE) / (ms / MS_PER_HOUR);
const far = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function sizeOf(pattern: Pattern | null, key: string | null): PatternSize | null {
  return pattern?.sizes.find((s) => s.key === key) ?? pattern?.sizes[0] ?? null;
}

/** Straight feet of each leg: line to turn 1, turn to turn, last turn to the line. Empty when the pattern has no fixed turns. */
export function legFeet(size: PatternSize | null): number[] {
  if (!size?.turns.length) return [];
  const stops: [number, number][] = [[0, 0], ...size.turns, [0, 0]];
  return stops.slice(1).map((p, i) => far(need(stops[i], "stop"), p));
}

/** "To barrel 1", "Barrel 1 to 2", ..., "Home". */
export function legNames(turnWord: string, legs: number): string[] {
  return Array.from({ length: legs }, (_, i) => (i === legs - 1 ? "Home" : i === 0 ? `To ${turnWord.toLowerCase()} 1` : `${turnWord} ${i} to ${i + 1}`));
}

export type LegRow = { name: string; ms: number; feet: number | null; mph: number | null; bestMs: number | null; lostMs: number | null };
/** One row per leg: its time, its speed, and how it compares with the best run. */
export function legRows(splits: number[] | null, pattern: Pattern | null, sizeKey: string | null, best: number[] | null): LegRow[] {
  if (!splits?.length) return [];
  const feet = legFeet(sizeOf(pattern, sizeKey));
  const fits = feet.length === splits.length;
  const comparable = best?.length === splits.length;
  return legNames(pattern?.turn_word ?? "Turn", splits.length).map((name, i) => {
    const ms = need(splits[i], "split"), ft = fits ? need(feet[i], "feet") : null, b = comparable ? need(best[i], "best split") : null;
    return { name, ms, feet: ft, mph: ft !== null && ms > 0 ? mph(ft, ms) : null, bestMs: b, lostMs: b === null ? null : ms - b };
  });
}

/** Where the most time went against the best run, or null when nothing was lost. */
export function mostLost(rows: LegRow[]): LegRow | null {
  const lost = rows.filter((r) => (r.lostMs ?? 0) > 0).sort((a, b) => (b.lostMs ?? 0) - (a.lostMs ?? 0));
  return lost[0] ?? null;
}

/** Time in each turn, going in to coming out: by the rider's leg when both were marked, by the horse's front otherwise. */
export function turnTimes(marks: RunMark[]): { turn: number; ms: number }[] {
  const out: { turn: number; ms: number }[] = [];
  for (let k = 1; k <= TURNS_MOST; k++) {
    for (const part of ["leg", "nose"] as const) {
      const at = (spot: string) => marks.find((m) => m.spot === spot && m.part === part)?.at_ms;
      const a = at(`b${k}_in`), b = at(`b${k}_out`);
      if (a === undefined || b === undefined || b <= a) continue;
      out.push({ turn: k, ms: b - a });
      break;
    }
  }
  return out;
}

export function spotName(spot: string, turnWord: string): string {
  const m = /^b(\d)(_in|_out)?$/.exec(spot);
  if (!m) return spot === "start" ? "Start line" : "Finish line";
  return `${turnWord} ${m[1]}${m[2] === "_in" ? ", going in" : m[2] === "_out" ? ", coming out" : ""}`;
}

/** Cells that begin like a formula get a quote mark, so a spreadsheet shows them as words. */
const cell = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const csv = (rows: (string | number | null)[][]) => rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
const seconds = (ms: number | null) => (ms === null ? null : (ms / MS_PER_SECOND).toFixed(TIME_DECIMALS));

/** crossings.csv: every crossing of a run, in video time and run time. */
export function crossingsCsv(run: Pick<RunDetail, "marks" | "start_ms">, turnWord: string): string {
  return csv([
    ["point", "part", "seconds in the video", "seconds in the run", "plus or minus seconds", "found by"],
    ...run.marks.map((m) => [spotName(m.spot, turnWord), m.part, seconds(m.at_ms), run.start_ms === null ? null : seconds(m.at_ms - run.start_ms), seconds(m.plus_minus_ms), m.how === "hand" ? "a person" : "the app"]),
  ]);
}

/** runs.csv: one line per run, for a download of everything. */
export function runsCsv(runs: { run_on: string; horse_name: string | null; arena: string | null; event_name: string | null; pattern: string; size: string | null; ground: string | null; video_ms: number | null; official_ms: number | null; splits_ms: number[] | null; tags: string[]; audience: string }[]): string {
  return csv([
    ["date", "horse", "arena", "event", "pattern", "size", "ground", "time from the video", "official time", "splits", "tags", "who sees it"],
    ...runs.map((r) => [r.run_on, r.horse_name, r.arena, r.event_name, r.pattern, r.size, r.ground, seconds(r.video_ms), seconds(r.official_ms), (r.splits_ms ?? []).map(seconds).join(" "), r.tags.join("; "), r.audience]),
  ]);
}

// Would these times have won a check at past shows? A look back at what really paid, never odds and never a promise.
import { isTotal, placeNumber, type RecordLine } from "./lines.ts";
import { runGroups } from "../../../../lib/same-run.ts";
import type { ShowLine } from "./event-depth.ts";

export type Window = { from: number; to: number };
export type ShowChance = { class_name: string; hits: number; of: number; windows: Window[] };

/** The latest runs' times, newest first, one per run. A clock reading beside No time doesn't count. */
export function myTimes(lines: RecordLine[], sport: string, most: number): number[] {
  const timed = lines.filter((l) => l.discipline === sport && !isTotal(l) && placeNumber(l.place) !== null && (l.time_sec ?? 0) > 0 && l.event_date);
  return runGroups(timed).map((r) => r[0]!).sort((a, b) => b.event_date!.localeCompare(a.event_date!)).slice(0, most).map((l) => l.time_sec!);
}

/** The times that got a check in each division of a class: from its winner to its slowest check. */
export function paidWindows(lines: ShowLine[]): Window[] {
  const groups = Map.groupBy(lines.filter((l) => !isTotal(l) && placeNumber(l.place) !== null && (l.time_sec ?? 0) > 0 && (l.money ?? 0) > 0), (l) => `${l.division ?? ""}|${l.go_round ?? ""}`);
  return [...groups.values()].map((g) => ({ from: Math.min(...g.map((l) => l.time_sec!)), to: Math.max(...g.map((l) => l.time_sec!)) })).sort((a, b) => a.from - b.from);
}

/** Faster than the fastest winner would have won it. Between two divisions' checks, it would not have been paid. */
const pays = (t: number, windows: Window[]) => windows.some((w, i) => (i === 0 || t >= w.from) && t <= w.to);

/** Goes by the show's biggest paid class, the one most people could enter. */
export function chanceAt(lines: ShowLine[], times: number[]): ShowChance | null {
  const classes = [...Map.groupBy(lines.filter((l) => l.class_name), (l) => l.class_name!)].sort((a, b) => b[1].length - a[1].length);
  for (const [class_name, all] of classes) {
    const windows = paidWindows(all);
    if (windows.length) return { class_name, windows, hits: times.filter((t) => pays(t, windows)).length, of: times.length };
  }
  return null;
}

/** Every past show counts the same, however many of them there are. */
export function overall(shows: ShowChance[]): number | null {
  const of = shows.reduce((n, s) => n + s.of, 0);
  return of ? shows.reduce((n, s) => n + s.hits, 0) / of : null;
}

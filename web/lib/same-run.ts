// One trip through the pattern can count in several classes (Open and Youth, or the 4D and a side pot). The source lists it once per class,
// each with its own place and pay. Those lines are one run: the same rider, horse and exact time at the same event. A line printed twice is still one run.
// The nightly count (yalls-backend/20261225_records_20_runs.sql) goes by the same rule.

import { divisionLabel } from "./division-words.ts";

export type RunLine = {
  class_name: string | null; division?: string | null; rider: string | null; horse: string | null; time_sec: number | null; event_ref?: string | null;
};

const classOf = (l: RunLine) => [l.class_name, divisionLabel(l.division)].filter(Boolean).join(" · ") || "Class not named";
const low = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

/** What makes two lines one run, or null when the line doesn't say enough to know. On one event's own page the lines carry no event. */
const keyOf = (l: RunLine) => (l.rider && l.event_ref !== null && l.time_sec != null && l.time_sec > 0
  ? [low(l.event_ref), low(l.rider), low(l.horse), l.time_sec.toFixed(3)].join("|") : null);

/** The lines sorted into runs: the lines of one run together, and a line that can't be matched on its own. */
export function runGroups<T extends RunLine>(lines: T[]): T[][] {
  const byRun = new Map<string, T[]>();
  const alone: T[][] = [];
  for (const l of lines) {
    const k = keyOf(l);
    if (!k) { alone.push([l]); continue; }
    const same = byRun.get(k);
    if (same) same.push(l);
    else byRun.set(k, [l]);
  }
  return [...byRun.values(), ...alone];
}

/** How many runs the lines stand for, and for a run in several classes, the other classes each of its lines belongs with. */
export function sameRuns<T extends RunLine>(lines: T[]): { runs: number; also: Map<T, string[]> } {
  const groups = runGroups(lines);
  const also = new Map<T, string[]>();
  for (const same of groups) {
    const classes = [...new Set(same.map(classOf))];
    if (classes.length > 1) for (const l of same) also.set(l, classes.filter((c) => c !== classOf(l)));
  }
  return { runs: groups.length, also };
}

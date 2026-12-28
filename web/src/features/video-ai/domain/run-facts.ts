import { legRows, turnTimes } from "./scorecard.ts";
import type { Pattern, RunDetail } from "./run-types.ts";
import { TIME_DECIMALS } from "./units.ts";
// A run's measured numbers as plain lines for the AI. No names of people, no place, no notes: only what was measured.
const MS = 1000;
const s = (ms: number) => `${(ms / MS).toFixed(TIME_DECIMALS)} s`;

export function runFacts(run: RunDetail, best: RunDetail | null, pattern: Pattern | null): string {
  const lines = [`Pattern: ${pattern?.name ?? run.pattern}.`];
  if (run.ground) lines.push(`Ground: ${run.ground}.`);
  if (run.tags.length) lines.push(`The rider tagged it: ${run.tags.join(", ")}.`);
  if (run.official_ms) lines.push(`Official time: ${s(run.official_ms)}.`);
  if (run.video_ms) lines.push(`Time from the video: ${s(run.video_ms)}${run.plus_minus_ms ? `, plus or minus ${s(run.plus_minus_ms)}` : ""}.`);
  if (best?.best_ms) lines.push(`This horse's best run of the same pattern: ${s(best.best_ms)}.`);
  for (const r of legRows(run.splits_ms, pattern, run.size, best?.splits_ms ?? null)) {
    lines.push(`${r.name}: ${s(r.ms)}${r.lostMs === null ? "" : `, ${r.lostMs >= 0 ? `${s(r.lostMs)} slower than` : `${s(-r.lostMs)} faster than`} the best run`}${r.mph === null ? "" : `, at least ${r.mph.toFixed(1)} mph on the straight line`}.`);
  }
  if (!run.splits_ms?.length) lines.push("The barrels were not marked, so there are no split times.");
  for (const t of turnTimes(run.marks)) lines.push(`Turn ${t.turn}, going in to coming out: ${s(t.ms)}.`);
  for (const t of run.numbers.turns ?? []) {
    const parts = [t.pocket_ft && `pocket about ${t.pocket_ft} ft`, t.strides && `${t.strides} strides`, t.lead && `${t.lead} lead`, t.entry_deg && `entry angle about ${t.entry_deg} degrees`, t.lean_deg && `lean about ${t.lean_deg} degrees`].filter(Boolean);
    if (parts.length) lines.push(`Turn ${t.turn}, measured by hand on the picture: ${parts.join(", ")}.`);
  }
  return lines.join("\n");
}

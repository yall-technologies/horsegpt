// Timer readings of one class, grouped by the run order number the live board shows.
export type SplitRow = { draw_position: number | null; kind: string; split_no: number | null; seconds: number | string | null; at: string | null };
export type RunTimes = { startedAt: string | null; splits: { no: number; seconds: number }[] };

/** Rows come oldest first, so a later start or a resent split replaces the earlier one. */
export function runTimes(rows: SplitRow[]): Map<number, RunTimes> {
  const runs = new Map<number, RunTimes>();
  for (const r of rows) {
    if (r.draw_position == null) continue;
    const run = runs.get(r.draw_position) ?? { startedAt: null, splits: [] };
    runs.set(r.draw_position, run);
    if (r.kind === "start") run.startedAt = r.at;
    if (r.kind !== "split" || r.split_no == null || r.seconds == null) continue;
    run.splits = [...run.splits.filter((s) => s.no !== r.split_no), { no: r.split_no, seconds: Number(r.seconds) }].sort((a, b) => a.no - b.no);
  }
  return runs;
}

"use client";
import { formatMs } from "@/lib/tools/runs";
import type { Gap } from "../../domain/compare";
import { spotName } from "../../domain/scorecard";

const words = (diffMs: number) => (diffMs === 0 ? "Even" : `First run ${formatMs(Math.abs(diffMs))} ${diffMs > 0 ? "behind" : "ahead"}`);

/** The difference at each mark both runs have passed. Times are from each run's start line. */
export function GapReadout({ gaps, turnWord, possible }: { gaps: Gap[]; turnWord: string; possible: boolean }) {
  return (
    <div aria-live="polite" className="grid gap-1 rounded-[12px] border border-line bg-card p-3">
      <p className="font-semibold">The gap so far</p>
      {gaps.length
        ? <ul className="grid gap-1">{gaps.map((g) => <li key={g.spot}>{spotName(g.spot, turnWord)}: {words(g.diffMs)}</li>)}</ul>
        : <p className="text-[15px] text-muted">{possible ? "Press play. The difference shows as both horses reach each mark." : "To see the gap, mark the start and the same turns or the finish on both runs of one pattern."}</p>}
    </div>
  );
}

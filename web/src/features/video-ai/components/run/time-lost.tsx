import { formatMs } from "@/lib/tools/runs";
import { mostLost, turnTimes, type LegRow } from "../../domain/scorecard";
import type { RunMark } from "../../domain/run-types";

/** Where the most time went, and how long each turn took. */
export function TimeLost({ rows, marks, turnWord }: { rows: LegRow[]; marks: RunMark[]; turnWord: string }) {
  const lost = mostLost(rows);
  const compared = rows.some((r) => r.lostMs !== null);
  const turns = turnTimes(marks);
  return (
    <div className="grid gap-2">
      {lost && lost.lostMs !== null && <p className="rounded-[12px] border border-line bg-gold-soft px-3 py-2 font-semibold">Most time lost: {lost.name}, {formatMs(lost.lostMs)} slower.</p>}
      {compared && !lost && <p className="rounded-[12px] border border-line bg-teal-soft px-3 py-2 font-semibold">No time lost on any leg against the best other run.</p>}
      {compared && <p className="text-[14px] text-muted">Best means the fastest other run of this horse on this pattern that you can see.</p>}
      {!compared && rows.length > 0 && <p className="text-[14px] text-muted">To compare legs, this horse needs another run on the same pattern with splits.</p>}
      {turns.length > 0 && (
        <div>
          <h3 className="text-[17px]">Turn times</h3>
          <ul className="grid gap-1">
            {turns.map((t) => <li key={t.turn}>{turnWord} {t.turn}, going in to coming out: <span className="font-semibold tabular-nums">{formatMs(t.ms)}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

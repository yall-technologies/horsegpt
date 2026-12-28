import type { LegRow } from "../../domain/scorecard";
import { formatMs } from "@/lib/tools/runs";
import { againstBest } from "./against-best";

/** One row per leg. Speed and the comparison are shown only when there is something to show. */
export function LegsTable({ rows, full }: { rows: LegRow[]; full: boolean }) {
  const speed = full && rows.some((r) => r.mph !== null);
  const compare = full && rows.some((r) => r.lostMs !== null);
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line bg-card">
      <table className="w-full text-left text-[14px] sm:text-[15px]">
        <caption className="sr-only">Split times for each leg of the run</caption>
        <thead className="bg-side">
          <tr>
            <th scope="col" className="px-2 py-2 sm:px-3">Leg</th>
            <th scope="col" className="px-2 py-2 sm:px-3">Time</th>
            {speed && <th scope="col" className="px-2 py-2 sm:px-3">At least mph</th>}
            {compare && <th scope="col" className="px-2 py-2 sm:px-3">Against best</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-t border-line">
              <th scope="row" className="px-2 py-2 font-semibold sm:px-3">{r.name}</th>
              <td className="px-2 py-2 tabular-nums sm:px-3">{formatMs(r.ms)}</td>
              {speed && <td className="px-2 py-2 tabular-nums sm:px-3">{r.mph === null ? "" : r.mph.toFixed(1)}</td>}
              {compare && <td className="px-2 py-2 tabular-nums sm:px-3">{againstBest(r.lostMs)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

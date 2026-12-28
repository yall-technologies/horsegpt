import { formatMs } from "@/lib/tools/runs";
import type { Pattern, RunDetail } from "../../domain/run-types";
import { legRows } from "../../domain/scorecard";

export const signed = (ms: number) => `${ms > 0 ? "+" : ms < 0 ? "−" : ""}${formatMs(Math.abs(ms))}`;

/** Each leg's time for both runs. Only for two runs of the same pattern with the same number of splits. */
export function LegTable({ a, b, pattern }: { a: RunDetail; b: RunDetail; pattern: Pattern | null }) {
  const note = (text: string) => <p className="rounded-[12px] border border-line bg-side px-4 py-3">{text}</p>;
  if (a.pattern !== b.pattern) return note("These runs are different patterns, so their splits can't be compared. You can still play them together.");
  if (!a.splits_ms?.length || a.splits_ms.length !== b.splits_ms?.length) return note("To see each leg side by side, both runs need splits. Mark the turns on each run.");
  const rows = legRows(a.splits_ms, pattern, a.size, b.splits_ms);
  return (
    <section aria-labelledby="legs" className="grid gap-2">
      <h2 id="legs" className="text-[19px]">Leg by leg</h2>
      {a.size !== b.size && note("The two patterns were set at different sizes, so some legs were longer than others.")}
      <table className="w-full table-fixed border-collapse rounded-[12px] border border-line bg-card text-[15px]">
        <thead>
          <tr className="border-b border-line text-left">
            {["Leg", "First", "Second", "Difference"].map((h) => <th key={h} scope="col" className="p-2">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className="border-b border-line">
              <th scope="row" className="long-text p-2 text-left font-semibold">{r.name}</th>
              <td className="p-2">{formatMs(r.ms)}</td>
              <td className="p-2">{r.bestMs === null ? "–" : formatMs(r.bestMs)}</td>
              <td className="p-2">{r.lostMs === null ? "–" : signed(r.lostMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-[14px] text-muted">A plus means the first run took longer on that leg.</p>
    </section>
  );
}

import Link from "next/link";
import { count, usd } from "@/components/results/format";
import type { SeasonKind } from "../domain/season";
import type { SeasonRow } from "../domain/season-rows";

const CENTS = 100;
/** Seasons beside each other, so one year can be held against another. */
export function SeasonTable({ rows, by }: { rows: SeasonRow[]; by: SeasonKind }) {
  if (rows.length <= 1) return null;
  return (
    <section aria-labelledby="sbs-h" className="grid gap-2">
      <h2 id="sbs-h">Season by season</h2>
      <div className="overflow-x-auto rounded-[16px] border border-line bg-card" tabIndex={0} role="region" aria-labelledby="sbs-h">
        <table className="w-full text-[15.5px]" data-testid="seasons">
          <thead><tr className="border-b border-line text-left">{["Season", "Runs", "Wins", "Checks", "Money", "Fees"].map((h, i) => <th key={h} scope="col" className={`px-3 py-3 font-semibold first:pl-4 last:pr-4 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line num">
            {rows.map((r) => (
              <tr key={r.year}>
                <th scope="row" className="pl-4 text-left"><Link href={`/results/season?year=${r.year}&by=${by}`} className="inline-flex min-h-12 items-center font-semibold underline">{r.year}</Link></th>
                {[count(r.runs), count(r.won), count(r.paid), usd(r.money), r.fees ? usd(r.spentCents / CENTS) : "–"].map((v, i) => <td key={i} className="px-3 text-right last:pr-4">{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

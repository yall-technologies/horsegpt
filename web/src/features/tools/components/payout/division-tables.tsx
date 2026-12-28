import { money } from "@/lib/producer-core";
import type { DivisionMoney } from "../../domain/payout";

/** One table a division: each paid place, its share and its money. */
export function DivisionTables({ divisions }: { divisions: DivisionMoney[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {divisions.map((d, i) => (
        <div key={i} tabIndex={0} role="region" aria-label={`Payout table ${i + 1} (scrolls sideways on small screens)`} className="overflow-x-auto rounded-[12px] border border-line bg-card">
          <table className="w-full border-collapse text-left text-[15.5px]">
            <caption className="bg-side px-3 py-2 text-left font-semibold">{`${divisions.length > 1 ? `${i + 1}D` : "Payout"}: ${money(d.cents)} (${d.pct}%)`}</caption>
            <thead className="text-[14px]"><tr><th scope="col" className="px-3 py-2">Place</th><th scope="col" className="px-3 py-2">Share</th><th scope="col" className="px-3 py-2 text-right">Pays</th></tr></thead>
            <tbody>
              {d.places.map((p) => (
                <tr key={p.place} className="border-t border-line"><td className="px-3 py-2 num">{p.place}</td><td className="px-3 py-2 num">{`${p.pct}%`}</td><td className="px-3 py-2 text-right num">{money(p.cents)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

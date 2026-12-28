import { usd } from "@/lib/incentives";
import type { ProgenyValue } from "../domain/sire-value";

const HEADS = ["Discipline", "Foals with results", "Earners", "Money counted", "Average per earner"];

export function ValueProgeny({ value }: { value: ProgenyValue }) {
  const lines = [...value.disciplines, { discipline: "All", ...value.total }];
  return (
    <div className="overflow-x-auto rounded-[14px] border border-line" tabIndex={0} role="region" aria-label="Foals' results by discipline">
      <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
        <thead className="bg-side"><tr>{HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr></thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.discipline} className="border-t border-line">
              <th scope="row" className="px-3 py-2 font-semibold">{l.discipline}</th>
              <td className="px-3 py-2 num">{l.foals}</td>
              <td className="px-3 py-2 num">{l.earners}</td>
              <td className="px-3 py-2 num">{usd(l.earned)}</td>
              <td className="px-3 py-2 num">{l.earners ? usd(Math.round(l.average)) : "No earners"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

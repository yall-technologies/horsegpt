import type { HorseRecordData } from "../../domain/extract-core";
import { dollars, money, shortDate } from "../../domain/extract-core";
import { SectionCard } from "./section-card";

// Earnings from the uploaded report, year by year, with the best check and the printed total.
export function EarningsCard({ record }: { record: HorseRecordData }) {
  const e = record.earnings;
  if (!e) return null;
  return (
    <SectionCard title={`${e.relation === "Dam" ? "Dam: " : ""}${e.horse}`} sources={[e.source]} id="earnings">
      <dl className="grid grid-cols-1 gap-4 md:grid-cols-[auto_auto_1fr] md:gap-10">
        <div>
          <dt className="text-[14.5px] text-muted">Earnings on the report, {e.years}</dt>
          <dd className="text-[32px] font-bold leading-tight tracking-[-0.01em] num md:text-[30px]">{dollars(e.total)}</dd>
        </div>
        <div>
          <dt className="text-[14.5px] text-muted">Placings</dt>
          <dd className="text-[32px] font-bold leading-tight num md:text-[30px]">{e.placings}</dd>
        </div>
        {e.best && (
          <div>
            <dt className="text-[14.5px] text-muted">Best check</dt>
            <dd className="font-semibold">{e.best}</dd>
          </div>
        )}
      </dl>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full border-collapse text-left text-[15.5px] num">
          <caption className="sr-only">Earnings by year for {e.horse}</caption>
          <thead>
            <tr className="border-b border-line text-[13.5px] text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">Year</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Owner</th>
              <th scope="col" className="hidden py-2 pr-3 font-semibold md:table-cell">Rider</th>
              <th scope="col" className="py-2 pr-3 text-right font-semibold">Placings</th>
              <th scope="col" className="py-2 text-right font-semibold">Earnings</th>
            </tr>
          </thead>
          <tbody>
            {e.rows.map((r) => (
              <tr key={r.year} className="border-b border-line align-top">
                <th scope="row" className="py-2.5 pr-3 font-semibold">
                  {r.year}
                  <span className="block text-[14px] font-normal text-muted md:hidden">{r.owners.join(", ")}, ridden by {r.riders.join(", ")}</span>
                </th>
                <td className="hidden py-2.5 pr-3 md:table-cell">{r.owners.join(", ")}</td>
                <td className="hidden py-2.5 pr-3 md:table-cell">{r.riders.join(", ")}</td>
                <td className="py-2.5 pr-3 text-right">{r.placings}</td>
                <td className="py-2.5 text-right">{money(r.earnings)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-bold">
              <th scope="row" className="py-2.5 pr-3">Total</th>
              <td className="hidden md:table-cell" /><td className="hidden md:table-cell" />
              <td className="py-2.5 pr-3 text-right">{e.placings}</td>
              <td className="py-2.5 text-right">{money(e.total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-[15px] text-muted">
        {e.reportDate && <>Report run {shortDate(e.reportDate)}, so later results aren&apos;t on it. </>}{e.note}
      </p>
    </SectionCard>
  );
}

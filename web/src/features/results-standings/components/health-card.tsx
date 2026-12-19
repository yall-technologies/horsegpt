import { ErrorState } from "@core/ui/error-state";
import { healthLines, type HealthRow } from "../domain/telemetry";

// W28 StatBook health card (spec Section 10): every measure, today, this period and the one before, with the parts.
// A table so it reads well with a screen reader and on a phone (it scrolls sideways, the label column stays first).
const TREND = { up: "Up", down: "Down", same: "Same" } as const;

export function HealthCard({ ok, rows, days }: { ok: boolean; rows: HealthRow[]; days: number }) {
  if (!ok) return <ErrorState title="The health card didn't load" body="Try again in a minute." />;
  const lines = healthLines(rows);
  return (
    <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Health numbers, scrolls sideways">
      <table className="w-full min-w-[640px] text-left text-[15px]">
        <caption className="sr-only">StatBook health: today, the last {days} days and the {days} days before</caption>
        <thead className="text-[13px] uppercase tracking-wide text-muted">
          <tr><th scope="col" className="py-2 pr-3">Measure</th><th scope="col" className="py-2 pr-3">Today</th>
            <th scope="col" className="py-2 pr-3">Last {days} days</th><th scope="col" className="py-2 pr-3">Before</th><th scope="col" className="py-2">Trend</th></tr>
        </thead>
        <tbody className="divide-y divide-line">{lines.map((l) => (
          <tr key={l.measure} className="align-top">
            <th scope="row" className="py-2 pr-3 font-semibold">{l.label}<span className="block text-[13px] font-normal text-muted">{l.parts.join(" · ") || l.unit}</span></th>
            <td className="num py-2 pr-3">{l.today}</td><td className="num py-2 pr-3">{l.now}</td><td className="num py-2 pr-3">{l.before}</td>
            <td className="py-2">{TREND[l.trend]}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

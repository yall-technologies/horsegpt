import { longDate } from "@/lib/care-dates";
import { stateName } from "@/lib/travel/states";
import type { OutbreakOrder } from "../domain/outbreak";

/** What one outbreak order says, with its official page and the day that page was read. */
export function OutbreakOrderWords({ order: o }: { order: OutbreakOrder }) {
  return (
    <div className="grid gap-2">
      <p className="long-text">{o.words}</p>
      {o.zoneWords && <p className="long-text"><span className="font-semibold">From an infested zone:</span> {o.zoneWords}</p>}
      <p className="text-[15px]">{o.endsOn && <>In effect until {longDate(o.endsOn)}, unless the state extends it. </>}Read on {longDate(o.checkedOn)} from <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold long-text">{o.sourceName}<span className="sr-only"> (opens in a new tab)</span></a>.</p>
    </div>
  );
}

/** One order on the state rules page. */
export function OutbreakOrderCard({ order: o, children }: { order: OutbreakOrder; children?: React.ReactNode }) {
  return (
    <details className="rounded-[14px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">Into {stateName(o.state)} from {o.fromStates.map(stateName).join(", ")}{!o.active && " (switched off)"}</summary>
      <div className="py-2"><OutbreakOrderWords order={o} /></div>
      {children}
    </details>
  );
}

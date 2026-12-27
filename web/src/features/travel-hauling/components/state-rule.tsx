import { longDate } from "@/lib/care-dates";
import { stateName } from "@/lib/travel/states";
import type { EntryRule } from "../domain/papers";

/** One state's rule in plain words, with the official page it came from and the day it was read. */
export function StateRule({ rule: r, children }: { rule: EntryRule; children?: React.ReactNode }) {
  const lines = [["Coggins", r.cogginsWords], ["Foals", r.foalWords], ["Health certificate", r.certificateWords], ["Permit", r.permitWords], ["Also", r.otherWords]] as const;
  return (
    <details className="rounded-[14px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">Bringing a horse into {stateName(r.state)}</summary>
      <dl className="grid gap-2 py-2">
        {lines.map(([k, v]) => v && <div key={k}><dt className="font-semibold">{k}</dt><dd className="long-text">{v}</dd></div>)}
      </dl>
      <p className="pb-2 text-[15px] text-muted">Read on {longDate(r.checkedOn)} from <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold long-text">{r.sourceName}<span className="sr-only"> (opens in a new tab)</span></a>.</p>
      {children}
    </details>
  );
}

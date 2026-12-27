import { shortDate } from "@/lib/care-dates";
import { dollars, facts } from "@core/forms/show";
import { Badge } from "@core/ui";
import { SureForm } from "@core/ui/sure-form";
import { undoEntry } from "../actions/undo-entry";
import { ENTRY_WORDS, PAID_HOW } from "../config/limits";
import type { Entry } from "../domain/types";
import { CARD } from "./counter-frame";

/** Every charge, payment and credit, newest first. Only the store can take one back. */
export function EntryList({ rows, today, store }: { rows: Entry[]; today: string; store: boolean }) {
  if (!rows.length) return <p className="text-muted">Nothing on this account yet.</p>;
  return (
    <ul aria-label="On this account" className="grid gap-2">
      {rows.map((e) => (
        <li key={e.id} className={CARD}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="font-semibold">{ENTRY_WORDS[e.kind]}</p><p className={e.voided ? "num line-through" : "num font-semibold"}>{e.kind === "charge" ? "" : "−"}{dollars(e.cents)}</p></div>
          <p className="text-[15px] text-muted long-text">{facts(shortDate(e.on_day, today), e.what !== ENTRY_WORDS[e.kind] && e.what, e.paid_how && PAID_HOW[e.paid_how], e.items)}</p>
          {(e.voided || e.over_limit || e.billed) && <div className="flex flex-wrap gap-2">{e.voided && <Badge>Taken back</Badge>}{e.billed && <Badge>On a statement</Badge>}{store && e.over_limit && !e.voided && <Badge tone="warn">Past the limit</Badge>}</div>}
          {store && e.kind !== "charge" && !e.voided && Number(e.used_cents) === 0 && !e.what.startsWith("Order ") && <SureForm action={undoEntry} hidden={{ entry: e.id }} label="Take it back" sure="Tap again to take it back" />}
        </li>
      ))}
    </ul>
  );
}

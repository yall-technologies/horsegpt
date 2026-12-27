import { OfficeForm } from "@/components/producer/office-form";
import type { Entry, Klass } from "@/lib/data/producer";
import { enterRoundAction } from "../actions/round-enter";
import { summaryClass } from "./section";

const live = (e: Entry) => !["scratched", "cancelled"].includes(e.status);
const same = (a: Entry, b: Entry) => a.rider_name === b.rider_name && a.horse_name === b.horse_name && a.entrant_id === b.entrant_id;

/** Tick who from the first class is in a side pot. */
export function SidePotEntries({ eventId, pot, firstId, entries }: { eventId: string; pot: Klass; firstId: string; entries: Entry[] }) {
  const inPot = entries.filter((e) => e.class_id === pot.id && live(e));
  const open = entries.filter((e) => e.class_id === firstId && live(e) && !inPot.some((x) => same(x, e)));
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className={summaryClass}>Put riders into {pot.name}</summary>
      {!open.length ? <p className="py-2 text-[15px] text-muted">Everyone entered is already in, or nobody is entered yet.</p> : (
        <OfficeForm action={enterRoundAction} hidden={{ event: eventId, class: pot.id }} submit={<>Put in the side pot<span className="sr-only">: {pot.name}</span></>} variant="secondary" className="py-2" label={`Put riders into ${pot.name}`}>
          <fieldset className="grid">
            <legend className="sr-only">Riders for {pot.name}</legend>
            {open.map((e) => (
              <label key={e.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="entry" value={e.id} className="h-5 w-5 shrink-0" /><span>{e.rider_name ?? "Rider"} · {e.horse_name ?? "Horse"}</span></label>
            ))}
          </fieldset>
        </OfficeForm>
      )}
    </details>
  );
}

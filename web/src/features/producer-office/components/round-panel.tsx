import { liveNumbers } from "@core/policy/live";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { classResults, type Entry, type Klass } from "@/lib/data/producer";
import { addRoundAction } from "../actions/round-add";
import { summaryClass } from "./section";
import { SidePotEntries } from "./round-entries";

const boxClass = "rounded-[12px] border border-line px-3 py-1";

/** Rounds and pots that use a first class: more goes, the short go, the average, side pots. */
export async function RoundPanel({ eventId, k, classes, entries }: { eventId: string; k: Klass; classes: Klass[]; entries: Entry[] }) {
  const rides = classes.filter((c) => c.rides_on === k.id);
  const [runs, { producer_short_go_top: top }] = await Promise.all([classResults(k.id), liveNumbers(["producer_short_go_top"])]);
  const has = (as: string) => rides.some((c) => c.rides_as === as);
  const free = 100 - rides.reduce((a, c) => a + Number(c.parent_share_pct), 0);
  const others = classes.filter((c) => c.id !== k.id && !c.rides_on && !classes.some((z) => z.rides_on === c.id));
  const hidden = (as: string) => ({ event: eventId, class: k.id, as });
  const share = (as: string) => (
    <Field label="Share of this class's purse (%)" htmlFor={`${as}-share-${k.id}`} hint={<><span>Still free: </span>{free}%</>}>
      <TextInput id={`${as}-share-${k.id}`} name="share_pct" inputMode="decimal" placeholder="0" aria-describedby={`${as}-share-${k.id}-hint`} />
    </Field>
  );
  const add = (as: string, title: string, submit: string, body: React.ReactNode, note?: string) => (
    <details className={boxClass}>
      <summary className={summaryClass}>{title}<span className="sr-only">: {k.name}</span></summary>
      {note && <p className="text-[15px] text-muted">{note}</p>}
      <OfficeForm action={addRoundAction} hidden={hidden(as)} submit={<>{submit}<span className="sr-only">: {k.name}</span></>} variant="secondary" className="py-2" label={`${title}: ${k.name}`}>{body}</OfficeForm>
    </details>
  );
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className={summaryClass}>Rounds and pots<span className="sr-only">: {k.name}</span></summary>
      <div className="grid gap-2 py-2">
        {add("next_go", "Add another go", "Add go", share("next_go"), "Everyone entered now comes along.")}
        {!has("short_go") && (runs.rows.some((r) => !r.no_time_code)
          ? add("short_go", "Add the short go", "Add short go", <>
              <Field label="How many come back" htmlFor={`top-${k.id}`}><TextInput id={`top-${k.id}`} name="top" inputMode="numeric" required defaultValue={String(top)} /></Field>
              {share("short_go")}
            </>, "The fastest come back. They run slowest to fastest.")
          : <p className="text-[15px] text-muted">The short go can be added after runs are saved.</p>)}
        {!has("average") && add("average", "Add the average", "Add average", share("average"), "Adds up every go. No extra runs.")}
        {add("sidepot", "Add a side pot", "Add side pot", <>
          <div className="grid gap-3 md:grid-cols-3">
            <Field label="Entry fee ($)" htmlFor={`sfee-${k.id}`}><TextInput id={`sfee-${k.id}`} name="fee" inputMode="decimal" required /></Field>
            <Field label="Office charge ($)" htmlFor={`soff-${k.id}`}><TextInput id={`soff-${k.id}`} name="office_fee" inputMode="decimal" placeholder="0" /></Field>
            <Field label="Added money ($)" htmlFor={`sadd-${k.id}`}><TextInput id={`sadd-${k.id}`} name="added" inputMode="decimal" placeholder="0" /></Field>
          </div>
          {share("sidepot")}
        </>)}
        {others.length > 0 && add("carryover", "Let another class use these runs", "Use these runs",
          <Field label="Which class" htmlFor={`use-${k.id}`}>
            <Select id={`use-${k.id}`} name="use_class" required defaultValue="">
              <option value="">Pick a class</option>
              {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>)}
        {rides.filter((c) => c.rides_as === "sidepot").map((c) => <SidePotEntries key={c.id} eventId={eventId} pot={c} firstId={k.id} entries={entries} />)}
      </div>
    </details>
  );
}

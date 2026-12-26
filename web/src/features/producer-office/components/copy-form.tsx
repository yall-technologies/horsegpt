import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { eventDates } from "@/lib/producer-core";
import { copyEventAction } from "../actions/copy-event";
import { summaryClass } from "./section";

export type CopyEvent = { id: string; name: string; starts_on: string; ends_on: string | null; role: string };
/** The jobs the database lets copy an event. */
export const canCopy = (e: CopyEvent) => ["owner", "secretary", "scorer"].includes(e.role);

function NewDayAndName({ prefix }: { prefix: string }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Field label="New first day" htmlFor={`${prefix}-day`}><TextInput id={`${prefix}-day`} name="starts_on" type="date" required /></Field>
      <Field label="New name (optional)" htmlFor={`${prefix}-name`} hint="Leave empty to keep the same name.">
        <TextInput id={`${prefix}-name`} name="name" maxLength={160} autoComplete="off" aria-describedby={`${prefix}-name-hint`} />
      </Field>
    </div>
  );
}

/** Under one event in the list. */
export function CopyEventRow({ e }: { e: CopyEvent }) {
  if (!canCopy(e)) return null;
  return (
    <details>
      <summary className={summaryClass}>Copy this event<span className="sr-only">: {e.name}</span></summary>
      <div className="grid gap-2 pb-2 pt-1">
        <p className="text-[15px] text-muted">Classes, prices, sponsors and staff come along. Entries, results and money do not.</p>
        <OfficeForm action={copyEventAction} hidden={{ event: e.id }} submit={<>Make the copy<span className="sr-only">: {e.name}</span></>} reset={false} label={`Copy ${e.name}`}>
          <NewDayAndName prefix={`cp-${e.id}`} />
        </OfficeForm>
      </div>
    </details>
  );
}

/** "Start from an event you ran" on the new event page. */
export function CopyFromEvent({ events }: { events: CopyEvent[] }) {
  const mine = events.filter(canCopy);
  if (!mine.length) return null;
  return (
    <section aria-labelledby="from-h" className="grid gap-3 rounded-[14px] border border-line bg-card p-4">
      <h2 id="from-h">Start from an event you ran</h2>
      <OfficeForm action={copyEventAction} submit="Copy event" variant="secondary" reset={false} label="Start from an event you ran">
        <Field label="Event to copy" htmlFor="cf-event">
          <Select id="cf-event" name="event" required defaultValue="">
            <option value="" disabled>Pick an event</option>
            {mine.map((e) => <option key={e.id} value={e.id}>{`${e.name} (${eventDates(e.starts_on, e.ends_on)})`}</option>)}
          </Select>
        </Field>
        <NewDayAndName prefix="cf" />
      </OfficeForm>
    </section>
  );
}

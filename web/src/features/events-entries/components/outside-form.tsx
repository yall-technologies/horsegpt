import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { saveOutsideAction } from "../actions/save-outside";
import { OUTSIDE_STATUS } from "../config/outside";
import type { OutsideEntry } from "../data/my-entries";
import type { CartHorse } from "../domain/entry-lines";
import { HorseFields } from "./horse-fields";

const DOLLAR = 100;

export function OutsideForm({ event, row, day, time, horses }: { event?: { id: string; slug: string; starts_on: string }; row?: OutsideEntry; day?: string; time?: string; horses: CartHorse[] }) {
  const id = row?.id ?? "new";
  const tied = event?.id ?? row?.event_id ?? null;
  return (
    <EventForm action={saveOutsideAction} hidden={{ ...(tied ? { event: tied } : {}), ...(event ? { slug: event.slug } : {}), ...(row ? { id: row.id } : {}) }} submit={row ? "Save changes" : "Keep this entry"} variant="secondary">
      <div className="grid gap-3 md:grid-cols-3">
        {!tied && <>
          <Field label="Show" htmlFor={`oe-show-${id}`}><TextInput id={`oe-show-${id}`} name="event_name" maxLength={160} defaultValue={row?.event_name} autoComplete="off" /></Field>
          <Field label="First day" htmlFor={`oe-start-${id}`}><TextInput id={`oe-start-${id}`} name="starts_on" type="date" defaultValue={row?.starts_on} /></Field>
          <Field label="Where (optional)" htmlFor={`oe-place-${id}`}><TextInput id={`oe-place-${id}`} name="place" maxLength={160} defaultValue={row?.place ?? ""} /></Field>
        </>}
        <Field label="Class" htmlFor={`oe-class-${id}`}><TextInput id={`oe-class-${id}`} name="class_name" maxLength={120} defaultValue={row?.class_name ?? ""} autoComplete="off" /></Field>
        <HorseFields id={`oe-${id}`} horses={horses} rider={row?.rider_name ?? ""} horse={row?.animal_id} horseName={row?.animal_id ? null : row?.horse_name} />
        <Field label="Where it stands" htmlFor={`oe-status-${id}`}><Select id={`oe-status-${id}`} name="status" defaultValue={row?.status ?? "entered"}>{OUTSIDE_STATUS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</Select></Field>
        <Field label="Entry fee" htmlFor={`oe-fee-${id}`}><TextInput id={`oe-fee-${id}`} name="fee" inputMode="decimal" placeholder="$" defaultValue={row?.fee_cents != null ? String(row.fee_cents / DOLLAR) : ""} /></Field>
        <Field label="Run day" htmlFor={`oe-day-${id}`}><TextInput id={`oe-day-${id}`} name="run_day" type="date" defaultValue={day ?? ""} /></Field>
        <Field label="Run time" htmlFor={`oe-time-${id}`}><TextInput id={`oe-time-${id}`} name="run_time" type="time" defaultValue={time ?? ""} /></Field>
        <Field label="Draw number" htmlFor={`oe-draw-${id}`}><TextInput id={`oe-draw-${id}`} name="draw" type="number" min={1} max={5000} defaultValue={row?.draw_position ?? ""} /></Field>
        <Field label="Confirmation number" htmlFor={`oe-conf-${id}`}><TextInput id={`oe-conf-${id}`} name="confirmation" maxLength={80} defaultValue={row?.confirmation ?? ""} autoComplete="off" /></Field>
        <Field label="Note" htmlFor={`oe-note-${id}`}><TextInput id={`oe-note-${id}`} name="note" maxLength={500} defaultValue={row?.note ?? ""} /></Field>
      </div>
    </EventForm>
  );
}

"use client";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { longDate } from "@/lib/care-dates";
import { saveJobAction } from "../actions/save-job";
import { CENTS, TEXT, WIDE } from "../config/limits";
import type { Job, JobBill, StockBarn } from "../domain/types";
import { JOB_STATUS } from "./job-words";
import { StockForm } from "./stock-form";

type JobEvent = { id: string; name: string; starts_on: string };
const PRICES = [["per_head", "per_head_cents", "Price a head"], ["per_run", "per_run_cents", "Price a run"], ["flat", "flat_cents", "Flat price"]] as const;

// Plan a stock job, or change one.
export function JobForm({ job, bill, events, uses, barns, money }: { job?: Job; bill?: JobBill | null; events: JobEvent[]; uses: string[]; barns: StockBarn[]; money: boolean }) {
  const id = useId();
  const [event, setEvent] = useState(job?.event_id ?? "");
  const known = !job?.event_id || events.some((e) => e.id === job.event_id);
  const useWords = job?.used_for && !uses.includes(job.used_for) ? [...uses, job.used_for] : uses;
  const barnChoices = barns.filter((b) => b.edit || b.id === job?.barn_id);
  return (
    <StockForm action={saveJobAction} submit={job ? "Save changes" : "Plan this job"} icon="check" variant={job ? "secondary" : "primary"} hidden={job ? { id: job.id } : undefined}>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label="Event on HorseGPT" htmlFor={`${id}-e`}>
          <Select key={job?.event_id ?? ""} id={`${id}-e`} name="event" defaultValue={job?.event_id ?? ""} onChange={(e) => setEvent(e.target.value)}>
            <option value="">Not listed: type a name</option>
            {!known && job?.event_id && <option value={job.event_id}>{job.name}</option>}
            {events.map((e) => <option key={e.id} value={e.id}>{`${e.name}, ${longDate(e.starts_on)}`}</option>)}
          </Select>
        </Field>
        <Field label={event ? "Who it's for (optional)" : "Who it's for"} htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="name" required={!event} maxLength={TEXT.title} defaultValue={job?.name ?? ""} autoComplete="off" /></Field>
        <Field label={event ? "First day (optional)" : "First day"} htmlFor={`${id}-s`}><TextInput id={`${id}-s`} name="starts_on" type="date" required={!event} defaultValue={job?.starts_on ?? ""} /></Field>
        <Field label="Last day (optional)" htmlFor={`${id}-x`}><TextInput id={`${id}-x`} name="ends_on" type="date" defaultValue={job?.ends_on ?? ""} /></Field>
        <Field label="Place" htmlFor={`${id}-p`}><TextInput id={`${id}-p`} name="place" maxLength={TEXT.title} defaultValue={job?.place ?? ""} autoComplete="off" /></Field>
        <Field label="Used for" htmlFor={`${id}-u`}>
          <Select key={job?.used_for ?? ""} id={`${id}-u`} name="used_for" defaultValue={job?.used_for ?? ""}><option value="">Not set</option>{useWords.map((u) => <option key={u} value={u}>{u}</option>)}</Select>
        </Field>
        <Field label="Head wanted" htmlFor={`${id}-h`}><TextInput id={`${id}-h`} name="head" type="number" inputMode="numeric" min={1} max={WIDE.head} defaultValue={job?.head_wanted ?? ""} /></Field>
        <Field label="Who to call" htmlFor={`${id}-c`}><TextInput id={`${id}-c`} name="contact" maxLength={TEXT.contact} defaultValue={job?.contact ?? ""} autoComplete="off" /></Field>
        {barnChoices.length > 0 && (
          <Field label="Barn" htmlFor={`${id}-b`}>
            <Select key={job?.barn_id ?? ""} id={`${id}-b`} name="barn" defaultValue={job?.barn_id ?? ""}><option value="">No barn</option>{barnChoices.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
          </Field>
        )}
        {job && (
          <Field label="Status" htmlFor={`${id}-st`}>
            <Select key={job.status} id={`${id}-st`} name="status" defaultValue={job.status}>{Object.entries(JOB_STATUS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
          </Field>
        )}
      </div>
      {money && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Price (optional)</legend>
          <div className="grid gap-3 md:grid-cols-4">
            {PRICES.map(([name, key, label]) => (
              <Field key={name} label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} inputMode="decimal" maxLength={TEXT.tag} defaultValue={bill?.[key] != null ? bill[key] / CENTS : ""} autoComplete="off" /></Field>
            ))}
            <Field label="Paid on" htmlFor={`${id}-pd`}><TextInput id={`${id}-pd`} name="paid_on" type="date" defaultValue={bill?.paid_on ?? ""} /></Field>
          </div>
          <p className="text-[14.5px] text-muted">This keeps your price. It doesn&apos;t charge anybody.</p>
        </fieldset>
      )}
      <Field label="Notes" htmlFor={`${id}-no`}><TextArea id={`${id}-no`} name="notes" maxLength={TEXT.body} defaultValue={job?.notes ?? ""} /></Field>
    </StockForm>
  );
}

"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { US_STATES } from "@/lib/travel/states";
import { saveOutbreakOrderAction } from "../actions/outbreak-orders";
import type { FormResult } from "../domain/form";
import type { OutbreakOrder } from "../domain/outbreak";
import { DISEASE_MAX, ORDER_DAYS_MAX, ORDER_LINE_MAX, ORDER_URL_MAX, ORDER_WORDS_MAX } from "../domain/outbreak-form";

const CHECK = "flex min-h-12 cursor-pointer items-center gap-3 font-semibold", BOX = "h-5 w-5 accent-[var(--color-teal)]";

/** Staff only: correct an outbreak order, switch it off when the state lifts it, or add one. */
export function OutbreakOrderForm({ order: o }: { order?: OutbreakOrder }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveOutbreakOrderAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3 border-t border-line py-3">
      {o ? <input type="hidden" name="order" value={o.id} /> : (
        <Field label="State with the order" htmlFor={`${id}s`}><Select id={`${id}s`} name="state" required><option value="">Pick a state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
      )}
      <Field label="Disease" htmlFor={`${id}d`}><TextInput id={`${id}d`} name="disease" required maxLength={DISEASE_MAX} defaultValue={o?.disease ?? ""} /></Field>
      <Field label="Horses coming from (two-letter codes)" htmlFor={`${id}f`}><TextInput id={`${id}f`} name="from_states" required defaultValue={o?.fromStates.join(", ") ?? ""} /></Field>
      <label className={CHECK}><input type="checkbox" name="next_door" defaultChecked={o?.nextDoor} className={BOX} />These states are next to the outbreak, not in it</label>
      <Field label="Certificate good for, in days (leave empty if it depends on the zone)" htmlFor={`${id}n`}><TextInput id={`${id}n`} name="certificate_days" type="number" inputMode="numeric" min={1} max={ORDER_DAYS_MAX} defaultValue={o?.certificateDays ?? ""} /></Field>
      <Field label="The rule in plain words" htmlFor={`${id}w`}><TextArea id={`${id}w`} name="words" required maxLength={ORDER_WORDS_MAX} defaultValue={o?.words ?? ""} /></Field>
      <Field label="From an infested zone (optional)" htmlFor={`${id}z`}><TextArea id={`${id}z`} name="zone_words" maxLength={ORDER_WORDS_MAX} defaultValue={o?.zoneWords ?? ""} /></Field>
      <Field label="Name of the official page" htmlFor={`${id}p`}><TextInput id={`${id}p`} name="source_name" required maxLength={ORDER_LINE_MAX} defaultValue={o?.sourceName ?? ""} /></Field>
      <Field label="Address of the official page" htmlFor={`${id}u`}><TextInput id={`${id}u`} name="source_url" required maxLength={ORDER_URL_MAX} defaultValue={o?.sourceUrl ?? ""} /></Field>
      <Field label="Last day of the order (optional)" htmlFor={`${id}e`}><TextInput id={`${id}e`} name="ends_on" type="date" defaultValue={o?.endsOn ?? ""} /></Field>
      <label className={CHECK}><input type="checkbox" name="active" defaultChecked={o?.active ?? true} className={BOX} />This order is in effect</label>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save order, checked today</Submit>
    </form>
  );
}

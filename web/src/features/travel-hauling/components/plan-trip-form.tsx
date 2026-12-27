"use client";
import { Field, Select, TextArea } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { editTripAction } from "../actions/edit-trip";
import { planTripAction } from "../actions/plan-trip";
import type { FormResult } from "../domain/form";
import { PlanBasicsFields } from "./plan-basics-fields";
import type { Choice, PlanInitial } from "./plan-initial";
import { PlanLoadFields } from "./plan-load-fields";
import { PlanPlaceFields } from "./plan-place-fields";
import { PlanRouteFields } from "./plan-route-fields";

const NOTES_MAX = 2000;
type Props = {
  initial?: PlanInitial; today: string; horses: Choice[]; trailers: Choice[]; trucks: Choice[];
  /** Saved packing lists to start from. Left out when editing, so the checklist stays as it is. */
  lists?: Choice[];
};

// One form for a new trip, a copy of one, and changing one.
export function PlanTripForm({ initial = {}, today, horses, trailers, trucks, lists }: Props) {
  const editing = Boolean(initial.tripId);
  const { state, run, onSubmit, pending } = useKeepForm<FormResult>(editing ? editTripAction : planTripAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-4">
      {initial.tripId && <input type="hidden" name="trip" value={initial.tripId} />}
      {initial.eventId && <input type="hidden" name="event" value={initial.eventId} />}
      <PlanBasicsFields initial={initial} today={today} />
      <PlanPlaceFields initial={initial} />
      <PlanRouteFields initial={initial} trucks={trucks} />
      <PlanLoadFields initial={initial} horses={horses} trailers={trailers} />
      {lists && (
        <Field label="Packing list" htmlFor="list">
          <Select id="list" name="list" defaultValue={initial.copyId ? `copy:${initial.copyId}` : ""}>
            {initial.copyId && <option value={`copy:${initial.copyId}`}>Same as the trip you&rsquo;re copying</option>}
            <option value="">Our usual list</option>
            {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </Select>
        </Field>
      )}
      <Field label="Notes (optional)" htmlFor="notes"><TextArea id="notes" name="notes" maxLength={NOTES_MAX} defaultValue={initial.notes ?? ""} /></Field>
      <Note result={state} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">{editing ? "Save changes" : "Save trip"}</Submit>
    </form>
  );
}

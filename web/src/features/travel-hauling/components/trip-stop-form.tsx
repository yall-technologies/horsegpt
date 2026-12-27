"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addStopAction } from "../actions/add-stop";
import { editStopAction } from "../actions/edit-stop";
import type { TripStop } from "../data/trip-stops";
import type { FormResult } from "../domain/form";
import { pairs, STOP_REASONS } from "../domain/words";

const HM = "00:00".length;

/** Add a stop (with `choices` from the stops list) or change one (`stop`). */
export function TripStopForm({ tripId, stop, choices = [] }: { tripId: string; stop?: TripStop; choices?: { id: string; label: string }[] }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(stop ? editStopAction : addStopAction, null);
  const id = useId();
  const input = (name: string, label: string, value: string | number | null | undefined, extra: React.ComponentProps<"input"> = {}) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} defaultValue={value ?? ""} {...extra} /></Field>
  );
  return (
    <form action={run} onSubmit={onSubmit} key={!stop && s?.ok ? s.id : "stop"} className="grid gap-3 py-2">
      <input type="hidden" name="trip" value={tripId} />
      {stop && (
        <>
          <input type="hidden" name="row" value={stop.id} />
          <input type="hidden" name="was" value={stop.place ?? ""} />
          <input type="hidden" name="lat" value={stop.lat ?? ""} />
          <input type="hidden" name="lng" value={stop.lng ?? ""} />
        </>
      )}
      {choices.length > 0 && (
        <Field label="From our stops list" htmlFor={`${id}-pick`} hint="Pick one, or type your own below.">
          <Select id={`${id}-pick`} name="stop" defaultValue="" aria-describedby={`${id}-pick-hint`}>
            <option value="">Type my own</option>
            {choices.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
      )}
      <Field label="What it's for" htmlFor={`${id}-reason`}>
        <Select id={`${id}-reason`} name="reason" defaultValue={stop?.reason ?? "rest"}>{pairs(STOP_REASONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {input("name", "Name of the stop", stop?.name, { maxLength: 160 })}
        {input("place", "Town and state", stop?.place, { maxLength: 200 })}
        {input("day", "Day you get there", stop?.arrive_on, { type: "date" })}
        {input("time", "About what time", stop?.arrive_time?.slice(0, HM), { type: "time" })}
        {input("nights", "Nights", stop?.nights, { type: "number", inputMode: "numeric", min: 0, max: 60 })}
        {input("phone", "Phone", stop?.phone, { type: "tel", maxLength: 25 })}
        {input("confirmation", "Confirmation number", stop?.confirmation, { maxLength: 80 })}
      </div>
      <label className="flex min-h-11 items-center gap-3 font-semibold">
        <input type="checkbox" name="booked" defaultChecked={stop?.booked} className="h-5 w-5 accent-[var(--color-teal)]" />It&rsquo;s booked
      </label>
      <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={500} defaultValue={stop?.notes ?? ""} /></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" variant="secondary" icon={stop ? "check" : "plus"} className="justify-self-start">{stop ? "Save stop" : "Add this stop"}</Submit>
    </form>
  );
}

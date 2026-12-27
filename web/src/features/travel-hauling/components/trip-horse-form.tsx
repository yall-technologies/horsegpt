"use client";
import { useId } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { saveHorseAction } from "../actions/save-horse";
import type { TripHorseEdit } from "../data/trip-horses";
import type { FormResult } from "../domain/form";
import { HORSE_MAX } from "../domain/horse-max";

const HM = "00:00".length;

/** Feed, pick-up and drop-off for a horse on the trip. With no `horse` it adds somebody else's. */
export function TripHorseForm({ tripId, rowId, horse }: { tripId: string; rowId?: string | null; horse?: Partial<TripHorseEdit> }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveHorseAction, null);
  const id = useId();
  const adding = !horse;
  const h = horse ?? {};
  const input = (name: string, label: string, value: string | null | undefined, max?: number, type = "text") => (
    <Field label={label} htmlFor={`${id}-${name}`}>
      <TextInput id={`${id}-${name}`} name={name} type={type} maxLength={max} defaultValue={(type === "time" ? value?.slice(0, HM) : value) ?? ""} />
    </Field>
  );
  const notes = (name: string, label: string, value: string | null | undefined) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextArea id={`${id}-${name}`} name={name} maxLength={HORSE_MAX.notes} defaultValue={value ?? ""} /></Field>
  );
  return (
    <form action={run} onSubmit={onSubmit} key={adding && s?.ok ? s.id : "horse"} className="grid gap-3 py-2">
      <input type="hidden" name="trip" value={tripId} />
      {rowId && <input type="hidden" name="row" value={rowId} />}
      {h.animal_id && <input type="hidden" name="animal" value={h.animal_id} />}
      {adding ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {input("name", "Horse's name", "", HORSE_MAX.name)}
          {input("owner", "Whose horse it is", "", HORSE_MAX.name)}
        </div>
      ) : (
        <>
          <input type="hidden" name="name" value={h.horse_name ?? ""} />
          <input type="hidden" name="owner" value={h.owner_name ?? ""} />
        </>
      )}
      {notes("feed", "Feed notes", h.feed_notes)}
      {!adding && notes("care", "Care notes", h.care_notes)}
      <div className="grid gap-3 sm:grid-cols-3">
        {input("pickupPlace", "Pick-up place", h.pickup_place, HORSE_MAX.place)}
        {input("pickupOn", "Pick-up day", h.pickup_on, undefined, "date")}
        {input("pickupTime", "Pick-up time", h.pickup_time, undefined, "time")}
        {input("dropoffPlace", "Drop-off place", h.dropoff_place, HORSE_MAX.place)}
        {!adding && input("dropoffOn", "Drop-off day", h.dropoff_on, undefined, "date")}
        {!adding && input("dropoffTime", "Drop-off time", h.dropoff_time, undefined, "time")}
        {!adding && input("stall", "Stall", h.stall, HORSE_MAX.stall)}
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" variant="secondary" icon={adding ? "plus" : "check"} className="justify-self-start">
        {adding ? "Add this horse" : "Save horse details"}
      </Submit>
    </form>
  );
}

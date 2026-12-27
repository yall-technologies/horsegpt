"use client";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addListToTripAction } from "../actions/add-list-to-trip";
import { keepTripListAction } from "../actions/keep-trip-list";
import type { FormResult } from "../domain/form";
import { PACKING_MAX } from "../domain/packing";

export function PackingForms({ tripId, lists }: { tripId: string; lists: { id: string; name: string }[] }) {
  const add = useKeepForm<FormResult>(addListToTripAction, null);
  const keep = useKeepForm<FormResult>(keepTripListAction, null);
  return (
    <>
      {lists.length > 0 && (
        <form action={add.run} onSubmit={add.onSubmit} className="grid gap-2">
          <input type="hidden" name="trip" value={tripId} />
          <Field label="Add everything from" htmlFor="pack-list"><Select id="pack-list" name="list">{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select></Field>
          <Note result={add.state} />
          <Submit pending={add.pending} busy="Adding…" variant="secondary" icon="plus" className="justify-self-start">Add this list</Submit>
        </form>
      )}
      <form action={keep.run} onSubmit={keep.onSubmit} className="grid gap-2">
        <input type="hidden" name="trip" value={tripId} />
        <Field label="Keep this trip&rsquo;s list as" htmlFor="pack-name"><TextInput id="pack-name" name="name" required maxLength={PACKING_MAX.name} /></Field>
        <Note result={keep.state} />
        <Submit pending={keep.pending} busy="Saving…" variant="secondary" icon="check" className="justify-self-start">Save list</Submit>
      </form>
    </>
  );
}

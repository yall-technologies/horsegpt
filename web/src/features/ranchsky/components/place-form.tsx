"use client";
import { Field, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addPlaceAction } from "../actions/add-place";
import { PLACE_MAX } from "../domain/place";

export function PlaceForm() {
  const { state: s, run, onSubmit, pending } = useKeepForm<Awaited<ReturnType<typeof addPlaceAction>>>(addPlaceAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <div key={s?.ok ? s.id : "new"} className="grid gap-3 sm:grid-cols-2">
        <Field label="US ZIP code or town" htmlFor="place-q"><TextInput id="place-q" name="q" required maxLength={PLACE_MAX.search} /></Field>
        <Field label="Name for it (optional)" htmlFor="place-label"><TextInput id="place-label" name="label" maxLength={PLACE_MAX.label} /></Field>
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Looking it up…" variant="secondary" icon="plus" className="justify-self-start">Add this place</Submit>
    </form>
  );
}

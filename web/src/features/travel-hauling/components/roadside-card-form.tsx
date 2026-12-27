"use client";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { saveRoadsideAction } from "../actions/roadside";
import type { RoadsideCard } from "../data/roadside";
import type { FormResult } from "../domain/form";
import { ROADSIDE_MAX as MAX } from "../domain/roadside";

export function RoadsideCardForm({ card }: { card: RoadsideCard | null }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveRoadsideAction, null);
  return (
    <details className="rounded-[16px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">{card ? "Change your roadside card" : "Fill in your roadside card before you need it"}</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 py-2">
        <Field label="Roadside plan (optional)" htmlFor="rc-name"><TextInput id="rc-name" name="plan_name" maxLength={MAX.name} defaultValue={card?.plan_name ?? ""} /></Field>
        <Field label="Its phone number (optional)" htmlFor="rc-phone"><TextInput id="rc-phone" name="plan_phone" type="tel" maxLength={MAX.phone} defaultValue={card?.plan_phone ?? ""} /></Field>
        <Field label="Your member number (optional)" htmlFor="rc-number"><TextInput id="rc-number" name="plan_number" maxLength={MAX.number} defaultValue={card?.plan_number ?? ""} /></Field>
        <Field label="Your rig in words (optional)" htmlFor="rc-rig" hint="Color, make, plate, how many horses it holds"><TextInput id="rc-rig" name="rig_words" maxLength={MAX.rig} aria-describedby="rc-rig-hint" defaultValue={card?.rig_words ?? ""} /></Field>
        <Field label="Anything else to say on the phone (optional)" htmlFor="rc-notes"><TextArea id="rc-notes" name="notes" maxLength={MAX.notes} defaultValue={card?.notes ?? ""} /></Field>
        <Note result={s} />
        <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save card</Submit>
      </form>
    </details>
  );
}

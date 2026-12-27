"use client";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addRigCheckAction } from "../actions/add-rig-check";
import type { FormResult } from "../domain/form";
import { pairs, RIG_CHECKS } from "../domain/words";
import type { RigKind } from "../domain/rig-words";

export function RigCheckForm({ rigId, kind }: { rigId: string; kind: RigKind }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addRigCheckAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <input type="hidden" name="rig" value={rigId} />
      <div key={s?.ok ? s.id : "new"} className="grid gap-3 sm:grid-cols-2">
        <Field label="What did you check?" htmlFor="check-kind">
          <Select id="check-kind" name="kind" defaultValue="tires">{pairs(RIG_CHECKS).map(([k, words]) => <option key={k} value={k}>{words}</option>)}</Select>
        </Field>
        <Field label="What it is (needed for Something else)" htmlFor="check-label"><TextInput id="check-label" name="label" maxLength={120} /></Field>
        <Field label="Done on" htmlFor="done_on"><TextInput id="done_on" name="done_on" type="date" /></Field>
        <Field label="Due again on" htmlFor="due_on"><TextInput id="due_on" name="due_on" type="date" /></Field>
        {kind === "truck" && <Field label="Odometer miles (optional)" htmlFor="odometer"><TextInput id="odometer" name="odometer" inputMode="numeric" maxLength={10} /></Field>}
        <Field label="Notes (optional)" htmlFor="check-notes" className="sm:col-span-2"><TextArea id="check-notes" name="notes" maxLength={500} /></Field>
        <label className="flex min-h-11 items-center gap-3 sm:col-span-2">
          <input type="checkbox" name="calendar" defaultChecked className="h-6 w-6 accent-[var(--color-teal)]" />Put it on my calendar
        </label>
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="plus" className="justify-self-start">Add to upkeep</Submit>
    </form>
  );
}

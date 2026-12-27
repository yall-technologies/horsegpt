"use client";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addRigAction } from "../actions/add-rig";
import type { FormResult } from "../domain/form";

export function RigAddForm() {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addRigAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <div key={s?.ok ? s.id : "new"} className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <Field label="What is it?" htmlFor="rig-kind">
          <Select id="rig-kind" name="kind" defaultValue="trailer"><option value="trailer">Trailer</option><option value="truck">Truck</option></Select>
        </Field>
        <Field label="Name" htmlFor="rig-name"><TextInput id="rig-name" name="name" required maxLength={80} placeholder="Blue gooseneck" /></Field>
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Adding…" icon="plus" className="justify-self-start">Add it</Submit>
    </form>
  );
}

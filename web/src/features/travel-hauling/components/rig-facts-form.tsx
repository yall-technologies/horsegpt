"use client";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { saveRigFactsAction } from "../actions/save-rig-facts";
import type { RigFacts } from "../data/rigs";
import type { FormResult } from "../domain/form";
import { rigTypesFor, type RigKind } from "../domain/rig-words";

type NumberKey = "stalls" | "empty_lb" | "max_lb" | "tow_lb" | "length_ft" | "height_ft";
const FIELDS: { key: NumberKey; label: string; only?: RigKind; decimal?: boolean; hint?: string }[] = [
  { key: "stalls", label: "Stalls", only: "trailer" },
  { key: "empty_lb", label: "Empty weight (lb)", only: "trailer" },
  { key: "max_lb", label: "Most it may weigh loaded (lb)", only: "trailer", hint: "GVWR on the plate by the hitch or inside the door" },
  { key: "tow_lb", label: "Most it may pull (lb)", only: "truck", hint: "In the owner's book or from your dealer" },
  { key: "length_ft", label: "Length (feet)", decimal: true },
  { key: "height_ft", label: "Height (feet)", decimal: true },
];

export function RigFactsForm({ rigId, kind, facts }: { rigId: string; kind: RigKind; facts?: RigFacts }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(saveRigFactsAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <input type="hidden" name="rig" value={rigId} />
      <div className="grid gap-3 sm:grid-cols-2 [&>.field]:content-start">
        <Field label="Type" htmlFor="rig_type">
          <Select id="rig_type" name="rig_type" defaultValue={facts?.rig_type ?? ""}>
            <option value="">Not picked</option>
            {rigTypesFor(kind).map(([k, words]) => <option key={k} value={k}>{words}</option>)}
          </Select>
        </Field>
        {FIELDS.filter((f) => !f.only || f.only === kind).map((f) => (
          <Field key={f.key} label={f.label} htmlFor={f.key} hint={f.hint}>
            <TextInput id={f.key} name={f.key} inputMode={f.decimal ? "decimal" : "numeric"} defaultValue={facts?.[f.key] ?? ""} maxLength={10} aria-describedby={f.hint ? `${f.key}-hint` : undefined} />
          </Field>
        ))}
        <Field label="License plate" htmlFor="plate"><TextInput id="plate" name="plate" defaultValue={facts?.plate ?? ""} maxLength={20} /></Field>
        <Field label="Tire size" htmlFor="tire_size"><TextInput id="tire_size" name="tire_size" defaultValue={facts?.tire_size ?? ""} maxLength={40} /></Field>
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save facts</Submit>
    </form>
  );
}

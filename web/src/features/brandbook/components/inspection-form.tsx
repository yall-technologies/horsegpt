"use client";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { say, StockForm, StockPicker, WordSelect, type FormResult, type PickAnimal } from "@features/cattle-stock";
import { saveInspectionAction } from "../actions/save-inspection";
import { FIELD, PAPER } from "../config/limits";
import type { Choice, Inspection } from "../domain/types";
import { sendPapers } from "./send-papers";
import { StateField } from "./state-field";

export type InspectionChoices = { brands: Choice[]; reasons: string[]; stock: PickAnimal[]; horses: PickAnimal[]; today: string };
type Props = InspectionChoices & { inspection?: Inspection; brand?: string; state?: string | null };

const save = async (prev: FormResult, f: FormData) => {
  const wrong = await sendPapers(f);
  return wrong ? say(false, wrong) : saveInspectionAction(prev, f);
};

/** Write down an inspection a brand inspector made, or change one. */
export function InspectionForm({ inspection: was, brand, state, brands, reasons, stock, horses, today }: Props) {
  const id = useId();
  const [round, setRound] = useState(0);
  const on = (key: "stock_id" | "animal_id") => (was?.animals ?? []).flatMap((a) => a[key] ?? []);
  return (
    <StockForm action={save} submit={was ? "Save changes" : "Save inspection"} icon="check" variant={was ? "secondary" : "primary"} hidden={was ? { id: was.id } : undefined} onDone={() => setRound((n) => n + 1)}>
      <div key={was ? JSON.stringify(was) : round} className="grid gap-4">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Day inspected" htmlFor={`${id}-on`}><TextInput id={`${id}-on`} name="inspected_on" type="date" required max={today} defaultValue={was?.inspected_on ?? today} /></Field>
          <Field label="Brand" htmlFor={`${id}-brand`}><Select id={`${id}-brand`} name="brand" defaultValue={was ? was.brand_id ?? "" : brand ?? ""}><option value="">No brand, or somebody else&apos;s</option>{brands.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</Select></Field>
          <WordSelect label="Why it was done" name="reason" words={reasons} value={was?.reason} empty="Not set" />
          <Field label="Certificate number" htmlFor={`${id}-cert`}><TextInput id={`${id}-cert`} name="certificate" maxLength={FIELD.word} defaultValue={was?.certificate ?? ""} autoComplete="off" /></Field>
          <Field label="Inspector" htmlFor={`${id}-by`}><TextInput id={`${id}-by`} name="inspector" maxLength={FIELD.line} defaultValue={was?.inspector ?? ""} autoComplete="off" /></Field>
          <StateField label="State" value={was ? was.state : state} />
          <Field label="Going to (optional)" htmlFor={`${id}-to`}><TextInput id={`${id}-to`} name="going_to" maxLength={FIELD.place} defaultValue={was?.going_to ?? ""} autoComplete="off" /></Field>
          <Field label="Good through (optional)" htmlFor={`${id}-until`} hint="The last day on the certificate."><TextInput id={`${id}-until`} name="good_until" type="date" defaultValue={was?.good_until ?? ""} aria-describedby={`${id}-until-hint`} /></Field>
          <Field label="Head on the certificate (optional)" htmlFor={`${id}-head`}><TextInput id={`${id}-head`} name="head" inputMode="numeric" defaultValue={was?.head ?? ""} autoComplete="off" /></Field>
          <Field label="Papers (optional)" htmlFor={`${id}-files`} hint={`Photos or PDFs of the certificate, up to ${PAPER.most}. Only you can open them.`}>
            <input id={`${id}-files`} name="files" type="file" multiple accept="image/*,application/pdf" aria-describedby={`${id}-files-hint`} className="input min-h-14 py-3" />
          </Field>
        </div>
        {stock.length > 0 && <StockPicker name="stock" label="Stock on it" rows={stock} start={on("stock_id")} />}
        {horses.length > 0 && <StockPicker name="horses" label="Horses on it" find="Find a horse" rows={horses} start={on("animal_id")} />}
        <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={FIELD.note} defaultValue={was?.notes ?? ""} /></Field>
      </div>
    </StockForm>
  );
}

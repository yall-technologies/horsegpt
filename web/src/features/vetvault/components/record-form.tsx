"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { CARE_KINDS } from "@/lib/care-kinds";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add a health record" action={saveRecordAction} saved="Record saved." failed="That record didn't save. Try again." disabled={horses.length === 0}>
      <HorseField horses={horses} defaultId={defaultAnimalId} />
      <Field label="Kind">
        <select className="input" name="kind" defaultValue="vet_visit" required>
          {CARE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
        </select>
      </Field>
      <Field label="Date"><input className="input" type="date" name="date" required /></Field>
      <Field label="Title"><input className="input" name="title" placeholder="Spring shots" required /></Field>
      <Field label="Notes"><input className="input" name="body" /></Field>
    </SaveForm>
  );
}

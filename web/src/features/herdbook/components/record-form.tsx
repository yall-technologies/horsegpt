"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add to a herd" action={saveRecordAction} saved="Herd saved." failed="That didn't save. Try again." disabled={horses.length === 0}>
      <Field label="Herd"><input className="input" name="herd_label" placeholder="Broodmares" required /></Field>
      <HorseField horses={horses} defaultId={defaultAnimalId} />
    </SaveForm>
  );
}

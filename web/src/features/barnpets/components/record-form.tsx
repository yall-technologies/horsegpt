"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add a barn pet" action={saveRecordAction} saved="Pet saved." failed="That pet didn't save. Try again." disabled={horses.length === 0}>
      <Field label="Pet"><input className="input" name="pet_kind" placeholder="Barn cat, goat, dog" required /></Field>
      <HorseField label="Lives with" horses={horses} defaultId={defaultAnimalId} />
    </SaveForm>
  );
}

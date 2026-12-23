"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add a brand" action={saveRecordAction} saved="Brand saved." failed="That brand didn't save. Try again.">
      <Field label="Brand"><input className="input" name="brand_label" placeholder="Rocking K, left hip" required /></Field>
      <HorseField horses={horses} defaultId={defaultAnimalId} none="The whole farm" />
    </SaveForm>
  );
}

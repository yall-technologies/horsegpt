"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add a semen tank" action={saveRecordAction} saved="Tank saved." failed="That tank didn't save. Try again." disabled={horses.length === 0}>
      <HorseField name="stallion_id" label="Stallion" horses={horses} defaultId={defaultAnimalId} />
      <Field label="Tank"><input className="input" name="tank_label" placeholder="Tank 1" required /></Field>
      <Field label="Straws"><input className="input num" name="straw_count" inputMode="numeric" placeholder="0" /></Field>
    </SaveForm>
  );
}

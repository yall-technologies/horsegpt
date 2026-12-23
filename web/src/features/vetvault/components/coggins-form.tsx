"use client";
import { Field, HorseField, SaveForm, type HorseOption } from "@core/ui";
import { cogginsCascadeTargets } from "@features/papertrail";
import { COGGINS_RESULTS } from "../config/coggins";
import { saveCogginsAction } from "../actions/save-coggins";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function CogginsForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Add a Coggins" action={saveCogginsAction} saved="Coggins saved." failed="That Coggins didn't save. Try again."
      submit="Save Coggins" note={`This also updates ${cogginsCascadeTargets().length} of your other apps.`} disabled={horses.length === 0}>
      <HorseField name="animal" horses={horses} defaultId={defaultAnimalId} />
      <Field label="Name for this record"><input className="input" name="title" defaultValue="Coggins" required /></Field>
      <Field label="Test date"><input className="input" type="date" name="date" required /></Field>
      <Field label="Result">
        <select className="input" name="result" defaultValue="" required>
          <option value="" disabled>Pick the result</option>
          {COGGINS_RESULTS.map((r) => <option key={r} value={r} className="capitalize">{r}</option>)}
        </select>
      </Field>
    </SaveForm>
  );
}

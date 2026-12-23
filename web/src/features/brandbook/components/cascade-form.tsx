"use client";
import { HorseField, SaveForm, type HorseOption } from "@core/ui";
import { runBrandCascadeAction } from "../actions/run-cascade";
import { brandCascadeTargets } from "../domain/cascade";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function CascadeForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Record a brand inspection" action={runBrandCascadeAction} saved="Inspection recorded." failed="That inspection didn't save. Try again." submit="Record inspection"
      disabled={horses.length === 0} keep note={`This also updates ${brandCascadeTargets().length} of your other apps.`}>
      <HorseField name="animal" horses={horses} defaultId={defaultAnimalId} />
    </SaveForm>
  );
}

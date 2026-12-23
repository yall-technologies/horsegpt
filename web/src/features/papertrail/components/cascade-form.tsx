"use client";
import { HorseField, SaveForm, type HorseOption } from "@core/ui";
import { runRegistrationCascadeAction } from "../actions/run-cascade";
import { registrationCascadeTargets } from "../domain/cascade";

type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function CascadeForm({ defaultAnimalId = "", horses = [] }: Props) {
  return (
    <SaveForm title="Send registration papers to your other apps" action={runRegistrationCascadeAction} saved="Papers sent." failed="Those papers didn't send. Try again." submit="Send papers"
      disabled={horses.length === 0} keep note={`This also updates ${registrationCascadeTargets().length} of your other apps.`}>
      <HorseField name="animal" horses={horses} defaultId={defaultAnimalId} />
    </SaveForm>
  );
}

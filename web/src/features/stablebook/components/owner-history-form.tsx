"use client";
import { Field, SaveForm } from "@core/ui";
import { recordOwnerAction } from "../actions/record-owner";

export function OwnerHistoryForm({ animalId }: { animalId: string }) {
  return (
    <SaveForm title="Add an owner" action={recordOwnerAction} saved="Owner added." failed="That owner didn't save. Try again." submit="Add owner">
      <input type="hidden" name="animal" value={animalId} />
      <Field label="Owner on the papers"><input className="input" name="owner" required /></Field>
    </SaveForm>
  );
}

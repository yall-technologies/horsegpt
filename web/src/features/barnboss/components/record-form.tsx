"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add a chore" action={saveRecordAction} saved="Chore saved." failed="That chore didn't save. Try again.">
      <Field label="Chore"><input className="input" name="title" placeholder="Clean the water troughs" required /></Field>
      <Field label="Barn"><input className="input" name="barn_label" placeholder="Main barn" required /></Field>
    </SaveForm>
  );
}

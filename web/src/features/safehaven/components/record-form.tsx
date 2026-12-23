"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add a rescue" action={saveRecordAction} saved="Rescue saved." failed="That rescue didn't save. Try again.">
      <Field label="Name or case"><input className="input" name="title" placeholder="Bay mare, intake" required /></Field>
    </SaveForm>
  );
}

"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add an alert" action={saveRecordAction} saved="Alert saved." failed="That alert didn't save. Try again.">
      <Field label="What happened?"><input className="input" name="title" placeholder="Back gate left open" required /></Field>
    </SaveForm>
  );
}

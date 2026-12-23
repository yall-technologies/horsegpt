"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add hay" action={saveRecordAction} saved="Hay saved." failed="That hay didn't save. Try again.">
      <Field label="Hay lot"><input className="input" name="lot_label" placeholder="Second cut, coastal, 120 bales" required /></Field>
    </SaveForm>
  );
}

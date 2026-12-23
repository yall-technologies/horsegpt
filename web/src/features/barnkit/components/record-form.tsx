"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add equipment" action={saveRecordAction} saved="Equipment saved." failed="That didn't save. Try again.">
      <Field label="What is it?"><input className="input" name="item_label" placeholder="Truck, trailer, saddle" required /></Field>
    </SaveForm>
  );
}

"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add a place" action={saveRecordAction} saved="Place saved." failed="That place didn't save. Try again.">
      <Field label="Place"><input className="input" name="place_label" placeholder="Hay barn, well house" required /></Field>
    </SaveForm>
  );
}

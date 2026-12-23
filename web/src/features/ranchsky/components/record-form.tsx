"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add a weather note" action={saveRecordAction} saved="Note saved." failed="That note didn't save. Try again.">
      <Field label="Note"><input className="input" name="note" placeholder="Arena is too wet to ride" required /></Field>
      <Field label="Barn"><input className="input" name="barn_label" placeholder="Main barn" required /></Field>
    </SaveForm>
  );
}

"use client";
import { Field, SaveForm } from "@core/ui";
import { saveFormatAction } from "../actions/save-format";

export function FormatForm() {
  return (
    <SaveForm title="Add a report format" action={saveFormatAction} saved="Format saved." failed="That format didn't save. Try again." submit="Save format">
      <Field label="Short code"><input className="input" name="code" required /></Field>
      <Field label="Name"><input className="input" name="label" required /></Field>
      <Field label="Columns" hint="Put a comma between each one."><input className="input" name="keys" placeholder="registered_name, reg_no, sire, dam" /></Field>
    </SaveForm>
  );
}

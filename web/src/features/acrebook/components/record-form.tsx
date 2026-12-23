"use client";
import { Field, SaveForm } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  return (
    <SaveForm title="Add a pasture or parcel" action={saveRecordAction} saved="Parcel saved." failed="That parcel didn't save. Try again.">
      <Field label="Name"><input className="input" name="parcel_label" placeholder="North pasture" required /></Field>
      <Field label="Kind">
        <select className="input" name="kind" defaultValue="ranch" required>
          <option value="ranch">Ranch</option>
          <option value="pasture">Pasture</option>
          <option value="arena">Arena</option>
        </select>
      </Field>
    </SaveForm>
  );
}

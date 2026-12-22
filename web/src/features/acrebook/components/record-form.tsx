"use client";
import { useState } from "react";
import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

export function RecordForm() {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveRecordAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Parcel saved.");
      } else {
        setStatus(res?.error || "Could not save parcel.");
      }
    } catch {
      setStatus("Could not save parcel.");
    }
  }

  return (
    <Card>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSubmit(e.currentTarget);
        }}
        className="grid gap-2"
      >
        <p>Parcel</p>
        <label className="grid gap-1">Parcel<input className="input min-h-12" name="parcel_label" required /></label>
        <label className="grid gap-1">Kind
          <select className="input min-h-12" name="kind" defaultValue="ranch" required>
            <option value="ranch">Ranch</option>
            <option value="pasture">Pasture</option>
            <option value="arena">Arena</option>
          </select>
        </label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

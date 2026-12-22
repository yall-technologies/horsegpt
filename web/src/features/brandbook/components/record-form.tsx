"use client";
import { useState } from "react";
import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";

type Props = { defaultAnimalId?: string };

export function RecordForm({ defaultAnimalId = "" }: Props) {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveRecordAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Brand mark saved.");
      } else {
        setStatus(res?.error || "Could not save brand mark.");
      }
    } catch {
      setStatus("Could not save brand mark.");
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
        <p>Brand mark</p>
        <label className="grid gap-1">Brand<input className="input min-h-12" name="brand_label" required /></label>
        <label className="grid gap-1">Horse UUID (optional)<input className="input min-h-12" name="animal_id" defaultValue={defaultAnimalId} /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

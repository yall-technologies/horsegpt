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
        setStatus("Herd record saved.");
      } else {
        setStatus(res?.error || "Could not save herd record.");
      }
    } catch {
      setStatus("Could not save herd record.");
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
        <p>Herd row</p>
        <label className="grid gap-1">Horse UUID<input className="input min-h-12" name="animal_id" defaultValue={defaultAnimalId} required /></label>
        <label className="grid gap-1">Herd<input className="input min-h-12" name="herd_label" required /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

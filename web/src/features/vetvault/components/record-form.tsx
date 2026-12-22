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
        setStatus("VetVault record saved.");
      } else {
        setStatus(res?.error || "Could not save VetVault record.");
      }
    } catch {
      setStatus("Could not save VetVault record.");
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
        <p>VetVault record</p>
        <label className="grid gap-1">Horse UUID<input className="input min-h-12" name="animal_id" defaultValue={defaultAnimalId} required /></label>
        <label className="grid gap-1">
          Kind
          <select className="input min-h-12" name="kind" defaultValue="medical" required>
            <option value="medical">Medical</option>
            <option value="regimen">Regimen</option>
            <option value="feed">Feed</option>
            <option value="coggins">Coggins</option>
          </select>
        </label>
        <label className="grid gap-1">Title<input className="input min-h-12" name="title" required /></label>
        <label className="grid gap-1">Notes<input className="input min-h-12" name="body" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

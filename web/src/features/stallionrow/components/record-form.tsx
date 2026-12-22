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
        setStatus("Tank record saved.");
      } else {
        setStatus(res?.error || "Could not save tank record.");
      }
    } catch {
      setStatus("Could not save tank record.");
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
        <p>Tank</p>
        <label className="grid gap-1">Stallion UUID<input className="input min-h-12" name="stallion_id" defaultValue={defaultAnimalId} required /></label>
        <label className="grid gap-1">Tank<input className="input min-h-12" name="tank_label" required /></label>
        <label className="grid gap-1">Straws<input className="input min-h-12" name="straw_count" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">Save</button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

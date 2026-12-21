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
        setStatus("Chore saved.");
      } else {
        setStatus(res?.error || "Could not save chore.");
      }
    } catch {
      setStatus("Could not save chore.");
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
        <p>Chore</p>
        <label className="grid gap-1">
          Barn
          <input className="input min-h-12" name="barn_label" required />
        </label>
        <label className="grid gap-1">
          Title
          <input className="input min-h-12" name="title" required />
        </label>
        <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
          Save
        </button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

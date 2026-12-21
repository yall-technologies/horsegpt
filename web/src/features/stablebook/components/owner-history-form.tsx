"use client";
import { useState } from "react";
import { recordOwnerAction } from "../actions/record-owner";

type Props = { animalId: string };

export function OwnerHistoryForm({ animalId }: Props) {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await recordOwnerAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Owner history recorded.");
      } else {
        setStatus(res?.error || "Could not record owner history.");
      }
    } catch {
      setStatus("Could not record owner history.");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(e.currentTarget);
      }}
      className="mt-2 grid gap-2"
    >
      <input type="hidden" name="animal" value={animalId} />
      <label className="grid gap-1">
        Owner of record
        <input className="input min-h-12" name="owner" required />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
        Record owner history
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

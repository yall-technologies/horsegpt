"use client";
import { useState } from "react";
import { runBrandCascadeAction } from "../actions/run-cascade";

type Props = { defaultAnimalId?: string };

export function CascadeForm({ defaultAnimalId = "" }: Props) {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await runBrandCascadeAction(new FormData(formEl));
      if (res?.ok) {
        setStatus("Brand inspection cascaded.");
      } else {
        setStatus(res?.error || "Could not run brand inspection cascade.");
      }
    } catch {
      setStatus("Could not run brand inspection cascade.");
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void handleSubmit(e.currentTarget);
      }}
      className="grid gap-2"
    >
      <label className="grid gap-1">
        Horse UUID
        <input className="input min-h-12" name="animal" defaultValue={defaultAnimalId} required />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
        Cascade brand inspection
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

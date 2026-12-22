"use client";
import { useState } from "react";
import { saveCogginsAction } from "../actions/save-coggins";

type Props = { defaultAnimalId?: string };

export function CogginsForm({ defaultAnimalId = "" }: Props) {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveCogginsAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Coggins saved and cascaded.");
      } else {
        setStatus(res?.error || "Could not save Coggins.");
      }
    } catch {
      setStatus("Could not save Coggins.");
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
      <label className="grid gap-1">
        Coggins title
        <input className="input min-h-12" name="title" required />
      </label>
      <label className="grid gap-1">
        Photo path
        <input className="input min-h-12" name="photo" />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
        Save Coggins and photo
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

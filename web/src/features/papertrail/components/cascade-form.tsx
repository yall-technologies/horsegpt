"use client";
import { useState } from "react";
import { runRegistrationCascadeAction } from "../actions/run-cascade";

type Props = { defaultAnimalId?: string };

export function CascadeForm({ defaultAnimalId = "" }: Props) {
  const [status, setStatus] = useState("");

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await runRegistrationCascadeAction(new FormData(formEl));
      if (res?.ok) {
        setStatus("Registration cascade completed.");
      } else {
        setStatus(res?.error || "Could not cascade registration papers.");
      }
    } catch {
      setStatus("Could not cascade registration papers.");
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
        Horse UUID for registration cascade
        <input className="input min-h-12" name="animal" defaultValue={defaultAnimalId} required />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline" type="submit">
        Cascade registration papers
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

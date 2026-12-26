"use client";
import { useState } from "react";
import Link from "next/link";
import { runRegistrationCascadeAction } from "../actions/run-cascade";
import { HorseOptions } from "@/components/horses/horse-options";

type HorseOption = { id: string; label: string };
type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function CascadeForm({ defaultAnimalId = "", horses = [] }: Props) {
  const [status, setStatus] = useState("");
  const initialHorse = defaultAnimalId || horses[0]?.id || "";
  const hasHorses = horses.length > 0;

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
        Horse for registration cascade
        <select className="input min-h-12" name="animal" defaultValue={initialHorse} disabled={!hasHorses} required>
          {hasHorses ? (
            <HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} />
          ) : (
            <option value="">No horses in your barn yet</option>
          )}
        </select>
      </label>
      {!hasHorses ? (
        <p className="text-muted">Add a horse in <Link className="underline" href="/horses">StableBook</Link> to cascade registration papers.</p>
      ) : null}
      <button className="inline-flex min-h-12 items-center font-semibold underline disabled:opacity-50" type="submit" disabled={!hasHorses}>
        Cascade registration papers
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

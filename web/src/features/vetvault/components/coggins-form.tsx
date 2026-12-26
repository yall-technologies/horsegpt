"use client";
import { useState } from "react";
import Link from "next/link";
import { COGGINS_RESULTS } from "../config/coggins";
import { saveCogginsAction } from "../actions/save-coggins";
import { HorseOptions } from "@/components/horses/horse-options";

type HorseOption = { id: string; label: string };
type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function CogginsForm({ defaultAnimalId = "", horses = [] }: Props) {
  const [status, setStatus] = useState("");
  const initialHorse = defaultAnimalId || horses[0]?.id || "";
  const hasHorses = horses.length > 0;

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveCogginsAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Coggins saved.");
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
        Horse
        <select className="input min-h-12" name="animal" defaultValue={initialHorse} disabled={!hasHorses} required>
          {hasHorses ? (
            <HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} />
          ) : (
            <option value="">No horses in your barn yet</option>
          )}
        </select>
      </label>
      {!hasHorses ? (
        <p className="text-muted">Add a horse in <Link className="underline" href="/horses">StableBook</Link> to save a Coggins.</p>
      ) : null}
      <label className="grid gap-1">
        Coggins title
        <input className="input min-h-12" name="title" required />
      </label>
      <label className="grid gap-1">
        Test date
        <input className="input min-h-12" type="date" name="date" required />
      </label>
      <label className="grid gap-1">
        Result
        <select className="input min-h-12" name="result" defaultValue="" required>
          <option value="" disabled>Pick the result</option>
          {COGGINS_RESULTS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
      </label>
      <label className="grid gap-1">
        Photo path
        <input className="input min-h-12" name="photo" />
      </label>
      <button className="inline-flex min-h-12 items-center font-semibold underline disabled:opacity-50" type="submit" disabled={!hasHorses}>
        Save Coggins and photo
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import { recordInspectionAction } from "../actions/record-inspection";

type HorseOption = { id: string; label: string };
type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function InspectionForm({ defaultAnimalId = "", horses = [] }: Props) {
  const [status, setStatus] = useState("");
  const initialHorse = defaultAnimalId || horses[0]?.id || "";
  const hasHorses = horses.length > 0;

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await recordInspectionAction(new FormData(formEl));
      if (res?.ok) {
        setStatus("Brand inspection recorded.");
      } else {
        setStatus(res?.error || "The inspection didn't save. Try again.");
      }
    } catch {
      setStatus("The inspection didn't save. Try again.");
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
            horses.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)
          ) : (
            <option value="">No horses in your barn yet</option>
          )}
        </select>
      </label>
      <label className="grid gap-1">
        Date on the inspection certificate
        <input className="input min-h-12" type="date" name="inspected_on" disabled={!hasHorses} required />
      </label>
      {!hasHorses ? (
        <p className="text-muted">Add a horse in <Link className="underline" href="/horses">StableBook</Link> to record a brand inspection.</p>
      ) : null}
      <button className="inline-flex min-h-12 items-center font-semibold underline disabled:opacity-50" type="submit" disabled={!hasHorses}>
        Record brand inspection
      </button>
      {status ? <p role="status">{status}</p> : null}
    </form>
  );
}

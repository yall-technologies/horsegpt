"use client";
import { useState } from "react";
import Link from "next/link";
import { Card } from "@core/ui";
import { saveRecordAction } from "../actions/save-record";
import { HorseOptions } from "@/components/horses/horse-options";

type HorseOption = { id: string; label: string };
type Props = { defaultAnimalId?: string; horses?: HorseOption[] };

export function RecordForm({ defaultAnimalId = "", horses = [] }: Props) {
  const [status, setStatus] = useState("");
  const initialHorse = defaultAnimalId || horses[0]?.id || "";
  const hasHorses = horses.length > 0;

  async function handleSubmit(formEl: HTMLFormElement) {
    try {
      const res = await saveRecordAction(new FormData(formEl));
      if (res?.ok) {
        formEl.reset();
        setStatus("Barn pet saved.");
      } else {
        setStatus(res?.error || "Could not save barn pet.");
      }
    } catch {
      setStatus("Could not save barn pet.");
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
        <p>Barn pet</p>
        <label className="grid gap-1">
          Horse
          <select className="input min-h-12" name="animal_id" defaultValue={initialHorse} disabled={!hasHorses} required>
            {hasHorses ? (
              <HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} />
            ) : (
              <option value="">No horses in your barn yet</option>
            )}
          </select>
        </label>
        {!hasHorses ? (
          <p className="text-muted">Add a horse in <Link className="underline" href="/horses">StableBook</Link> to link a barn pet.</p>
        ) : null}
        <label className="grid gap-1">Pet<input className="input min-h-12" name="pet_kind" required /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline disabled:opacity-50" type="submit" disabled={!hasHorses}>
          Save
        </button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

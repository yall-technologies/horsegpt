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
        <label className="grid gap-1">
          Stallion
          <select className="input min-h-12" name="stallion_id" defaultValue={initialHorse} disabled={!hasHorses} required>
            {hasHorses ? (
              <HorseOptions horses={horses.map((h) => ({ id: h.id, name: h.label }))} />
            ) : (
              <option value="">No horses in your barn yet</option>
            )}
          </select>
        </label>
        {!hasHorses ? (
          <p className="text-muted">Add a stallion in <Link className="underline" href="/horses">StableBook</Link> to log a semen tank.</p>
        ) : null}
        <label className="grid gap-1">Tank<input className="input min-h-12" name="tank_label" required /></label>
        <label className="grid gap-1">Straws<input className="input min-h-12" name="straw_count" /></label>
        <button className="inline-flex min-h-12 items-center font-semibold underline disabled:opacity-50" type="submit" disabled={!hasHorses}>
          Save
        </button>
        {status ? <p role="status">{status}</p> : null}
      </form>
    </Card>
  );
}

"use client";
import { useId, useState, useTransition } from "react";
import { useSubmit } from "./use-submit";
import { deleteVitalsAction, saveVitalsAction, type ActionResult } from "@/app/(app)/health/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";
import { longDate } from "@/lib/care-dates";
import type { Reading } from "@/lib/vitals";
import type { TempUnit, WeightUnit } from "@/lib/units";

// Log vitals and weight (any of the five numbers), and the list of readings with remove.
export function VitalsForm({ horseId, today, temp, weight }: { horseId: string; today: string; temp: TempUnit; weight: WeightUnit }) {
  const { result, pending, onSubmit } = useSubmit((fd) => saveVitalsAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log vitals and weight">
      <input type="hidden" name="horse" value={horseId} />
      <p className="text-muted">Fill in what you measured. Leave the rest empty.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Temperature" htmlFor={`${id}-temp`} hint="Usual: 99 to 101.5 °F (37.2 to 38.6 °C)">
          <div className="flex gap-2">
            <TextInput id={`${id}-temp`} name="temp" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-temp-hint`} className="min-w-0 flex-1" />
            <Select name="tempUnit" defaultValue={temp} aria-label="Temperature unit" className="w-24"><option value="F">°F</option><option value="C">°C</option></Select>
          </div>
        </Field>
        <Field label="Pulse" htmlFor={`${id}-pulse`} hint="Beats a minute. Usual: 28 to 44">
          <TextInput id={`${id}-pulse`} name="pulse" inputMode="numeric" autoComplete="off" aria-describedby={`${id}-pulse-hint`} />
        </Field>
        <Field label="Breathing" htmlFor={`${id}-resp`} hint="Breaths a minute. Usual: 8 to 16">
          <TextInput id={`${id}-resp`} name="resp" inputMode="numeric" autoComplete="off" aria-describedby={`${id}-resp-hint`} />
        </Field>
        <Field label="Weight" htmlFor={`${id}-weight`}>
          <div className="flex gap-2">
            <TextInput id={`${id}-weight`} name="weight" inputMode="decimal" autoComplete="off" className="min-w-0 flex-1" />
            <Select name="weightUnit" defaultValue={weight} aria-label="Weight unit" className="w-24"><option value="lb">lb</option><option value="kg">kg</option></Select>
          </div>
        </Field>
        <Field label="Body score" htmlFor={`${id}-bcs`} hint="1 (very thin) to 9 (very heavy). Usual: 4 to 6">
          <TextInput id={`${id}-bcs`} name="bcs" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-bcs-hint`} />
        </Field>
      </div>
      <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name="note" maxLength={300} autoComplete="off" /></Field>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save reading"}</Button>
      </div>
      <Note r={result} />
    </form>
  );
}

export function ReadingList({ readings, horseId }: { readings: Reading[]; horseId: string }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  const parts = (r: Reading) => [
    r.temp != null ? `${r.temp} °F` : null, r.pulse != null ? `pulse ${r.pulse}` : null, r.resp != null ? `${r.resp} breaths` : null,
    r.weight != null ? `${r.weight} lb` : null, r.bcs != null ? `body score ${r.bcs}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <div className="grid gap-2">
      <ul className="grid gap-2">
        {readings.slice(0, 12).map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] border border-line bg-card px-3 py-2">
            <span className="num font-semibold">{longDate(r.date)}</span>
            <span className="min-w-0 flex-1 long-text">{parts(r)}{r.note ? ` · ${r.note}` : ""}</span>
            <Button variant="ghost" size="sm" disabled={pending} aria-label={`Remove the reading from ${longDate(r.date)}`}
              onClick={() => start(async () => { try { setResult(await deleteVitalsAction(r.id, horseId)); } catch { setResult({ ok: false, message: "No signal. Nothing was removed." }); } })}>Remove</Button>
          </li>
        ))}
      </ul>
      <Note r={result} />
    </div>
  );
}

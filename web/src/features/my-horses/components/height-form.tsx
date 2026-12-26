"use client";
import { useActionState } from "react";
import { formatHeight, type HeightUnit } from "@/lib/units";
import { fmtDay } from "@/lib/care-dates";
import { Button, ConfirmButton, buttonClass } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { removeHeight } from "../actions/remove-height";
import { saveHeight } from "../actions/save-height";
import type { HorseHeight } from "../domain/height";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

export function HeightForm({ animalId, heights, unit, today }: { animalId: string; heights: HorseHeight[]; unit: HeightUnit; today: string }) {
  const [s, save, saving] = useActionState<StoryState, FormData>(saveHeight, null);
  const [gone, remove, removing] = useActionState<StoryState, FormData>(removeHeight, null);
  return (
    <div className="grid gap-3">
      <form key={heights.length} action={save} onSubmit={keepTyped(save)} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <input type="hidden" name="animal" value={animalId} />
        <div className="field"><label htmlFor="height">Height <span className="font-normal text-muted">{unit === "cm" ? "in centimeters" : "in hands, like 15.2"}</span></label>
          <input id="height" name="height" inputMode="decimal" autoComplete="off" className="input min-h-12" /></div>
        <div className="field"><label htmlFor="height-day">Measured on</label><input id="height-day" name="day" type="date" max={today} defaultValue={today} className="input min-h-12" /></div>
        <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save height"}</Button>
      </form>
      <Said s={s} />
      {heights.length > 0 && (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="heights">
          {heights.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span><span className="font-semibold tabular-nums">{formatHeight(h.inches, unit)}</span> <span className="text-muted">{fmtDay(h.measured_on)}</span></span>
              <form action={remove}><input type="hidden" name="id" value={h.id} /><ConfirmButton className={buttonClass("secondary")} label="Remove" confirmLabel="Tap again to remove" aria={`Remove the height from ${fmtDay(h.measured_on)}`} disabled={removing} /></form>
            </li>
          ))}
        </ul>
      )}
      <Said s={gone} />
    </div>
  );
}

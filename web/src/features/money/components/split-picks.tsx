"use client";
import { useState } from "react";
import type { HorseChoice } from "../domain/book";
import { boxAmount } from "../domain/form";
import { equalSplit } from "../../../../lib/expense-csv.ts";

/** Which horses a bill is for, and each one's part. Two or more share it equally unless the parts are typed. */
export function SplitPicks({ horses, parts = [] }: { horses: HorseChoice[]; parts?: { animalId: string; cents: number }[] }) {
  const [picked, setPicked] = useState<string[]>(parts.map((p) => p.animalId));
  const even = equalSplit(parts.reduce((n, p) => n + p.cents, 0), parts.map((p) => p.animalId));
  const [custom, setCustom] = useState(parts.some((p) => even.find((e) => e.id === p.animalId)?.cents !== p.cents));
  const toggle = (h: string) => setPicked((p) => (p.includes(h) ? p.filter((x) => x !== h) : [...p, h]));
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-semibold">Which horses?</legend>
      <p className="mb-2 text-muted">Pick one, or two or more to split the bill. Pick none for a barn-wide bill.</p>
      {horses.length === 0 ? <p className="text-muted">No horses on your list yet. You can still save the expense.</p> : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {horses.map((h) => (
            <li key={h.id}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                <input type="checkbox" name="horse" value={h.id} checked={picked.includes(h.id)} onChange={() => toggle(h.id)} className="h-6 w-6 accent-[#095751]" />
                <span className="long-text min-w-0 flex-1 font-medium">{h.name}</span>
                {custom && picked.length > 1 && picked.includes(h.id) && (
                  <span className="flex items-center gap-1"><span aria-hidden="true">$</span>
                    <input name={`amt_${h.id}`} inputMode="decimal" defaultValue={boxAmount(parts.find((p) => p.animalId === h.id)?.cents)} aria-label={`${h.name}'s part in dollars`} autoComplete="off" className="input num min-h-11 w-24" /></span>
                )}
              </label>
            </li>
          ))}
        </ul>
      )}
      {picked.length > 1 && (
        <div className="mt-3 grid gap-2">
          <label className="flex min-h-12 items-center gap-3"><input type="radio" name="split" value="equal" checked={!custom} onChange={() => setCustom(false)} className="h-5 w-5 accent-[#095751]" />Split equally</label>
          <label className="flex min-h-12 items-center gap-3"><input type="radio" name="split" value="custom" checked={custom} onChange={() => setCustom(true)} className="h-5 w-5 accent-[#095751]" />I&apos;ll set each horse&apos;s part</label>
        </div>
      )}
    </fieldset>
  );
}

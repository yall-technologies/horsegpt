"use client";
import type { HorseChoice } from "../domain/book";

/** Horses to tick. The form reads them as "horse", once for each. */
export function HorsePicks({ horses, picked = [], legend, help }: { horses: HorseChoice[]; picked?: string[]; legend: string; help?: string }) {
  if (!horses.length) return null;
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {help && <p className="mb-2 text-muted">{help}</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {horses.map((h) => (
          <li key={h.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" name="horse" value={h.id} defaultChecked={picked.includes(h.id)} className="h-6 w-6 accent-[#095751]" />
              <span className="long-text min-w-0 flex-1 font-medium">{h.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

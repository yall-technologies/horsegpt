"use client";
import { cx } from "@core/ui/cx";
import { TONES, toneClass } from "../config/looks";
import type { AppTone } from "../domain/types";

export function AdminTonePicker({ value, onPick }: { value: AppTone; onPick: (tone: AppTone) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="label mb-1">Color</legend>
      <div className="flex flex-wrap gap-2">
        {TONES.map((t) => (
          <label key={t.tone} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border border-control-line px-3 has-[:checked]:border-2 has-[:checked]:border-teal">
            <input type="radio" name="tone" value={t.tone} checked={value === t.tone} onChange={() => onPick(t.tone)} className="h-5 w-5" />
            <span aria-hidden="true" className={cx("h-6 w-6 rounded-[8px] border", toneClass(t.tone))} />
            {t.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

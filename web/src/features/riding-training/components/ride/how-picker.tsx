"use client";
import { useState } from "react";
import { HOW_LABEL } from "../../domain/ride-core";
import { RATING_MAX } from "../../config/limits";

/** "How did it go?" as five big radio buttons (1 to 5). */
export function HowPicker({ name = "how", defaultValue, legend = "How did it go? (optional)" }: { name?: string; defaultValue?: number | null; legend?: string }) {
  const [v, setV] = useState<string>(defaultValue ? String(defaultValue) : "");
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[15px] font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map((n) => (
          <label key={n} className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-3.5 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${v === String(n) ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
            <input type="radio" name={name} value={n} checked={v === String(n)} onChange={() => setV(String(n))} className="sr-only" />
            {n} · {HOW_LABEL[n]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

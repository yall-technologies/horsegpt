"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";

/** A plain form that puts the chosen runs in the page's address. */
export function RunPicker({ runs, chosen, max }: { runs: { id: string; label: string }[]; chosen: string[]; max: number }) {
  const [picked, setPicked] = useState(chosen);
  return (
    <form method="get" action="/video/reels" className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="mb-2 font-semibold">Pick up to {max} {max === 1 ? "run" : "runs"}</legend>
        <div className="grid max-h-[50vh] gap-2 overflow-y-auto">
          {runs.map((r) => {
            const on = picked.includes(r.id);
            return (
              <label key={r.id} className="flex min-h-11 items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-2">
                <input type="checkbox" name="run" value={r.id} checked={on} disabled={!on && picked.length >= max} className="h-5 w-5 shrink-0"
                  onChange={() => setPicked((p) => (on ? p.filter((x) => x !== r.id) : [...p, r.id]))} />
                <span className="long-text">{r.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <p aria-live="polite" className="text-[15px] text-muted">{picked.length} picked.</p>
      <div><Button type="submit" variant="primary" disabled={!picked.length}>Use these runs</Button></div>
    </form>
  );
}

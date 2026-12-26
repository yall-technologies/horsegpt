"use client";
import type { ReactNode } from "react";

/** A box to tick, with an optional line on what it does. */
export function Tick({ on, onChange, hint, children }: { on: boolean; onChange: (on: boolean) => void; hint?: string; children: ReactNode }) {
  return (
    <label className="flex min-h-12 items-start gap-3 py-2">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-teal)]" />
      <span><span className="block font-semibold">{children}</span>{hint && <span className="block text-[14.5px] text-muted">{hint}</span>}</span>
    </label>
  );
}

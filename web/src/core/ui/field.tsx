import type { ReactNode } from "react";

// One labelled form row. Put any input, select or textarea with class "input" inside.
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[15px] font-semibold">
      {label}
      <span className="grid gap-1.5 font-normal">{children}</span>
      {hint ? <span className="text-[14px] font-normal text-muted">{hint}</span> : null}
    </label>
  );
}

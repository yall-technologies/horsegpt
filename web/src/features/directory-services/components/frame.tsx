import type { ReactNode } from "react";

/** A part that opens when tapped, so a long screen stays short. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rounded-[16px] border border-line bg-card px-4">
      <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{title}</summary>
      <div className="grid gap-4 pb-4 pt-1">{children}</div>
    </details>
  );
}

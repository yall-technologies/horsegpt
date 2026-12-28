import type { ReactNode } from "react";

/** A job for the herd that opens when tapped. */
export function HerdSection({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">{title}</summary>
      <div className="p-4 pt-0">{children}</div>
    </details>
  );
}

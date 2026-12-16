"use client";
import { useState, type ReactNode } from "react";

// A "+" section that starts open or shut. Only the first value of `open` counts: when a save makes the page
// re-render with a different value, the section stays as the person left it, so the "Saved" note stays in view.
export function Disclosure({ summary, children, open = false, id }: { summary: string; children: ReactNode; open?: boolean; id?: string }) {
  const [startOpen] = useState(open);
  return (
    <details id={id} open={startOpen} className="group rounded-[16px] border border-line bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-semibold md:px-5 [&::-webkit-details-marker]:hidden">
        {summary}
        <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-45 text-[22px] leading-none">+</span>
      </summary>
      <div className="border-t border-line px-4 py-4 md:px-5">{children}</div>
    </details>
  );
}

import type { ReactNode } from "react";

/** A form that stays folded until it's wanted. */
export const MoreBox = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="rounded-[14px] border border-line bg-card px-4 py-2">
    <summary className="flex min-h-12 cursor-pointer items-center font-semibold">{title}</summary>
    <div className="pb-3 pt-2">{children}</div>
  </details>
);

import type { ReactNode } from "react";

/** One part of a page, with its own heading. */
export function Part({ id, title, sub, children, className = "" }: { id: string; title: string; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={`${id}-h`} className={`grid grid-cols-[minmax(0,1fr)] gap-3 ${className}`}>
      <div><h2 id={`${id}-h`} className="text-[19px]">{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
export const boxClass = "grid gap-2 rounded-[16px] border border-line bg-card p-4";

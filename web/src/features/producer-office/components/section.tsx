import type { ReactNode } from "react";

/** One part of an office screen, with an address of its own (#payouts). */
export function Section({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`}>{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
/** A row of plain facts in boxes: [name, value]. */
export function Facts({ items, label }: { items: [string, ReactNode][]; label: string }) {
  return (
    <dl aria-label={label} className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {items.map(([k, v]) => <div key={k} className="rounded-[12px] bg-side px-3 py-2"><dt className="text-[13.5px] text-muted">{k}</dt><dd className="text-[19px] font-bold num">{v}</dd></div>)}
    </dl>
  );
}
export const Line = ({ children }: { children: ReactNode }) => <p className="rounded-[12px] border border-line bg-card px-4 py-3">{children}</p>;
export const cardClass = "grid gap-2 rounded-[14px] border border-line bg-card p-4";
export const linkClass = "font-semibold text-teal-dark underline underline-offset-4";
export const summaryClass = "inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark underline underline-offset-4";

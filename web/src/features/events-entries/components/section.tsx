import type { ReactNode } from "react";

/** One part of an event page, with an address of its own (#questions). */
export function Section({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`}>{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
export const Line = ({ children }: { children: ReactNode }) => <p className="rounded-[12px] border border-line bg-card px-4 py-3">{children}</p>;
export const linkClass = "font-semibold text-teal-dark underline underline-offset-4";

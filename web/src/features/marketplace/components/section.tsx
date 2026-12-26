import type { ReactNode } from "react";

/** One part of a Marketplace page, with an address of its own (#questions). */
export function Section({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`} className="text-[19px]">{title}</h2>{sub && <p className="text-[15.5px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
export const Box = ({ children, className = "" }: { children: ReactNode; className?: string }) => <div className={`grid gap-2 rounded-[16px] border border-line bg-card p-4 ${className}`}>{children}</div>;
export const linkClass = "font-semibold text-teal-dark underline underline-offset-4";

import type { ReactNode } from "react";
import { useId } from "react";
import { cx } from "@core/ui/cx";

/** A titled part of a screen. */
export function Part({ title, about, action, children, className }: { title: string; about?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cx("grid content-start gap-3", className)}>
      <div className="flex min-h-12 flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52"><h2 id={id}>{title}</h2>{about && <p className="text-[15px] text-muted">{about}</p>}</div>
        {action}
      </div>
      {children}
    </section>
  );
}
/** Rows with a line between them, the way every barn list looks. */
export function Rows({ label, children }: { label: string; children: ReactNode }) {
  return <ul aria-label={label} className="divide-y divide-line rounded-[16px] border border-line bg-card">{children}</ul>;
}
export function Row({ title, more, side, children, label, id }: { id?: string; title: ReactNode; more?: ReactNode; side?: ReactNode; children?: ReactNode; label?: string }) {
  return (
    <li id={id} aria-label={label} className="grid scroll-mt-24 gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-48"><p className="long-text font-semibold">{title}</p>{more && <div className="long-text text-[15px] text-muted">{more}</div>}</div>
        {side}
      </div>
      {children}
    </li>
  );
}
export const Quiet = ({ children }: { children: ReactNode }) => <p className="rounded-[16px] border border-line bg-card p-4 text-muted">{children}</p>;

import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";

/** The shell around every screen here: a way back, a title, one narrow column. */
export function BizFrame({ title, sub, back, action, wide, children }: { title: string; sub?: ReactNode; back: { href: string; label: string }; action?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <div className={cx("mx-auto grid grid-cols-[minmax(0,1fr)] gap-4", wide ? "max-w-[960px]" : "max-w-[760px]")}>
      <div>
        <Link href={back.href} className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />{back.label}</Link>
        <PageHeader title={title} sub={sub} action={action} />
      </div>
      {children}
    </div>
  );
}
/** A titled part of a screen. */
export function Part({ id, title, sub, action, children }: { id: string; title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid scroll-mt-20 grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2"><div><h2 id={`${id}-h`}>{title}</h2>{sub && <p className="text-[15px] text-muted">{sub}</p>}</div>{action}</div>
      {children}
    </section>
  );
}
/** A part that opens when tapped, so a long screen stays short. */
export function Fold({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="rounded-[16px] border border-line bg-card px-4">
      <summary className="flex min-h-14 cursor-pointer items-center font-semibold">{title}</summary>
      <div className="grid gap-4 pb-4 pt-1">{children}</div>
    </details>
  );
}
export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <li className={cx("grid gap-2 rounded-[16px] border border-line bg-card p-4", className)}>{children}</li>;
}
export const Quiet = ({ children }: { children: ReactNode }) => <p className="rounded-[16px] border border-line bg-side p-4 text-[15.5px]">{children}</p>;

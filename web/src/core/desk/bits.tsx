import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@core/ui/card";
import { Icon, type IconName } from "@core/ui/icons";

/** A row of numbers. One with an address opens the list behind it. */
export function NumberRow({ items }: { items: { label: string; value: number | string; href?: string }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((n) => (
        <Card key={n.label} className="grid content-between gap-1"><dt className="text-[14.5px] text-muted">{n.href ? <Link href={n.href} className="inline-flex min-h-11 items-center">{n.label}</Link> : <span className="inline-flex min-h-11 items-center">{n.label}</span>}</dt><dd className="num text-[26px] font-bold">{typeof n.value === "number" ? n.value.toLocaleString("en-US") : n.value}</dd></Card>
      ))}
    </dl>
  );
}

/** A tall row that opens another screen. */
export const DoorRow = ({ href, icon, title, words, end }: { href: string; icon: IconName; title: string; words?: ReactNode; end?: ReactNode }) => (
  <li><Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 text-ink no-underline hover:bg-soft"><Icon name={icon} className="shrink-0 text-teal" /><span className="min-w-0 flex-1"><span className="block font-semibold long-text">{title}</span>{words && <span className="block text-[14.5px] text-muted long-text">{words}</span>}</span>{end}<Icon name="chevronRight" size={18} className="shrink-0 text-muted" /></Link></li>
);
export const Rows = ({ children, label }: { children: ReactNode; label?: string }) => <ul aria-label={label} className="divide-y divide-line rounded-[16px] border border-line bg-card">{children}</ul>;
export const Part = ({ id, title, action, children }: { id: string; title: string; action?: ReactNode; children: ReactNode }) => (
  <section aria-labelledby={id} className="grid grid-cols-[minmax(0,1fr)] gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 id={id} className="text-[20px]">{title}</h2>{action}</div>{children}</section>
);
/** A form that stays folded until it's wanted. */
export const Fold = ({ title, open, children }: { title: string; open?: boolean; children: ReactNode }) => (
  <details open={open} className="rounded-[16px] border border-line bg-card"><summary className="flex min-h-14 cursor-pointer items-center gap-2 px-4 font-semibold"><Icon name="plus" size={18} className="text-teal" />{title}</summary><div className="border-t border-line p-4">{children}</div></details>
);

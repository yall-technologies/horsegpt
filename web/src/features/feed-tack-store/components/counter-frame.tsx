import type { ReactNode } from "react";
import { PageHeader, Tabs } from "@core/ui";

export type CounterTab = "counter" | "sell" | "accounts" | "stock" | "orders" | "delivery" | "setup";
const TABS: { key: CounterTab; href: string; label: string }[] = [
  { key: "counter", href: "/counter", label: "Counter" }, { key: "sell", href: "/pos", label: "Register" }, { key: "orders", href: "/counter/orders", label: "Orders" },
  { key: "accounts", href: "/counter/accounts", label: "House accounts" }, { key: "stock", href: "/counter/stock", label: "Stock" },
  { key: "delivery", href: "/counter/delivery", label: "Delivery" }, { key: "setup", href: "/counter/setup", label: "Setup" },
];
export const linkClass = "inline-flex min-h-11 items-center font-semibold text-teal-dark underline underline-offset-4 long-text";
export const CARD = "grid min-w-0 gap-2 rounded-[16px] border border-line bg-card p-4";

/** Every CounterTop screen: its title and the store's tabs. */
export function CounterFrame({ tab, title, sub, action, children }: { tab: CounterTab; title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-[960px] grid-cols-[minmax(0,1fr)] content-start gap-5">
      <div className="no-print min-w-0"><PageHeader title={title} sub={sub} action={action} /><Tabs label="CounterTop" items={TABS} current={tab} /></div>
      {children}
    </div>
  );
}
export function Part({ id, title, sub, children }: { id: string; title: string; sub?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="grid min-w-0 scroll-mt-20 gap-3">
      <div><h2 id={`${id}-h`} className="text-[19px]">{title}</h2>{sub && <p className="text-[15px] text-muted">{sub}</p>}</div>
      {children}
    </section>
  );
}
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-[14.5px] text-muted">{label}</dt><dd className="text-[20px] font-bold num long-text">{children}</dd></div>;
}
export const NotLoaded = ({ what }: { what: string }) => <p role="alert" className="error-box">{`${what} didn't load. Nothing was lost. Reload to try again.`}</p>;

import "server-only";
import Link from "next/link";
import { getTz } from "@core/config/tz";
import { EmptyState } from "@core/ui/empty-state";
import { ErrorState } from "@core/ui/error-state";
import { Icon } from "@core/ui/icons";
import { PageHeader } from "@core/ui/page-header";
import { Section } from "@/components/breeding/bits";
import { todayIn } from "@/lib/care-dates";
import { isOpenOrder } from "../domain/order-words";
import { loadOrders } from "../services/load-orders";
import type { SemenOrder } from "../domain/orders-types";
import { OrderCard } from "./order-card";

const GROUPS = [
  { side: "stallion", id: "mine-h", title: "For my stallions", empty: "No orders for your stallions. They show here when a mare's side orders semen." },
  { side: "mare", id: "mares-h", title: "For my mares", empty: "No orders for your mares. Once a booking is accepted, order from that breeding's page." },
] as const;
const openFirst = (a: SemenOrder, b: SemenOrder) => Number(isOpenOrder(b.state)) - Number(isOpenOrder(a.state));

export async function OrdersScreen() {
  const [orders, tz] = await Promise.all([loadOrders(), getTz()]);
  const today = todayIn(tz);
  return (
    <div className="mx-auto grid max-w-[900px] grid-cols-[minmax(0,1fr)] gap-6">
      <p><Link href="/breeding" className="inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Breeding</Link></p>
      <PageHeader title="Semen orders" sub="From asked for to the container coming back." />
      {orders.state === "error" ? <ErrorState title="Your orders didn't load" body="Nothing is lost. Try again in a minute." />
        : orders.state === "missing" ? <EmptyState icon="file" title="Semen orders aren't switched on yet" body="They're being set up. Your breedings are safe." action={{ label: "Back to breeding", href: "/breeding" }} />
        : GROUPS.map((g) => {
          const rows = orders.rows.filter((o) => o.side === g.side).sort(openFirst);
          return (
            <Section key={g.id} id={g.id} title={g.title}>
              {rows.length ? <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">{rows.map((o) => <li key={o.id}><OrderCard o={o} today={today} /></li>)}</ul> : <p className="text-muted">{g.empty}</p>}
            </Section>
          );
        })}
    </div>
  );
}

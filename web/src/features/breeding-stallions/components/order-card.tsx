import Link from "next/link";
import { Badge } from "@core/ui/badge";
import { Card } from "@core/ui/card";
import { Fact } from "@/components/breeding/bits";
import { longDate, shortDate } from "@/lib/care-dates";
import { KIND_WORDS, ORDER_WORDS } from "../domain/order-words";
import type { SemenOrder } from "../services/load-orders";
import { OrderMoves } from "./order-moves";

const dosesWords = (n: number) => (n === 1 ? "1 dose" : `${n} doses`);

export function OrderCard({ o, today }: { o: SemenOrder; today: string }) {
  const short = o.stock != null && o.stock < o.doses && (o.state === "asked" || o.state === "accepted");
  const overdue = Boolean(o.container_due_on && !o.container_back_on && o.container_due_on < today);
  return (
    <Card className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="grid gap-1">
        <h3 className="long-text">{o.stallion_name ?? "Stallion"} for {o.mare_name ?? "a mare"}</h3>
        <p className="flex flex-wrap items-center gap-2">
          <Badge tone={o.state === "declined" || o.state === "cancelled" ? "neutral" : "teal"}>{ORDER_WORDS[o.state]}</Badge>
          {o.side === "stallion" && o.stock != null && <span className="text-[15px]">{dosesWords(o.stock)} on hand</span>}
          {short && <Badge tone="danger">Not enough on hand</Badge>}
          {overdue && <Badge tone="danger">Container overdue</Badge>}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-3">
        <Fact label="Needed">{longDate(o.needed_on)}</Fact>
        <Fact label="Order">{KIND_WORDS[o.kind]}, {dosesWords(o.doses)}</Fact>
        {o.asker && <Fact label="Ordered by">{o.asker}</Fact>}
        {o.shipped_on && <Fact label="Shipped">{shortDate(o.shipped_on, today)}</Fact>}
        {o.courier && <Fact label="Courier">{o.courier}</Fact>}
        {o.tracking && <Fact label="Tracking">{o.tracking}</Fact>}
        {o.arrived_on && <Fact label="Arrived">{shortDate(o.arrived_on, today)}</Fact>}
        {o.container_back_on ? <Fact label="Container">Back {shortDate(o.container_back_on, today)}</Fact>
          : o.container_due_on ? <Fact label="Container due back">{shortDate(o.container_due_on, today)}</Fact> : null}
      </dl>
      <div className="grid gap-0.5">
        <p className="text-[14px] text-muted">Ship to</p>
        <p className="font-semibold long-text">{o.ship_name}</p>
        <p className="whitespace-pre-line long-text">{o.ship_address}</p>
        {o.ship_phone && <p><a href={`tel:${o.ship_phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-12 items-center">{o.ship_phone}</a></p>}
      </div>
      {o.note && <p className="long-text">Order note: {o.note}</p>}
      {o.answer && <p className="long-text">Answer: {o.answer}</p>}
      <p><Link href={`/breeding/${o.breeding_id}/contract`} className="inline-flex min-h-12 items-center">Contract</Link></p>
      <OrderMoves o={o} today={today} />
    </Card>
  );
}

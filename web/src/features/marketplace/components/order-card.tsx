import type { ReactNode } from "react";
import { Badge } from "@core/ui";
import { usd } from "@/lib/market/core";
import { orderState, PAY_WORDS } from "../domain/order-words";
import type { ShopOrder } from "../domain/shop-types";

export const orderDay = (at: string) => new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** One order, as the buyer or the shop sees it. */
export function OrderCard({ o, side, title, children }: { o: ShopOrder; side: "buyer" | "shop"; title: ReactNode; children?: ReactNode }) {
  return (
    <li className="grid min-w-0 gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={o.status === "cancelled" ? "neutral" : o.status === "done" ? "ok" : "teal"}>{orderState(o, side)}</Badge>
        {o.status !== "cancelled" && <Badge tone={o.paid ? "ok" : "warn"}>{o.paid ? "Paid" : "Not paid yet"}</Badge>}
        {o.deal_problem && <Badge tone="warn">A problem is open</Badge>}
      </div>
      <p className="font-semibold long-text">{title}</p>
      <p className="text-[15px] text-muted"><span>Order</span> <span className="num">{o.number}</span> · {orderDay(o.sold_at)}</p>
      <ul className="grid gap-0.5">
        {o.lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span className="min-w-0 long-text">{l.qty} × {l.title}</span><span className="num">{usd(l.price_cents * l.qty)}</span></li>)}
      </ul>
      {o.off_cents > 0 && <p className="text-[15px]"><span>Code takes off</span> {usd(o.off_cents)}</p>}
      {o.ship_cents > 0 && <p className="text-[15px]"><span>Shipping</span> {usd(o.ship_cents)}</p>}
      <p className="font-bold"><span>Total</span> <span className="num">{usd(o.total_cents)}</span></p>
      <p className="text-[15px] text-muted">{PAY_WORDS[o.pay_how]}</p>
      {o.kind === "online" && <p className="text-[15px]">{o.pickup ? "Pickup" : "Shipping to:"} {!o.pickup && <span className="whitespace-pre-line long-text">{o.ship_to}</span>}</p>}
      {(o.carrier || o.tracking) && <p className="text-[15px] long-text"><span>Tracking:</span> {[o.carrier, o.tracking].filter(Boolean).join(" ")}</p>}
      {o.note && <p className="whitespace-pre-line text-[15px] long-text"><span>Note:</span> {o.note}</p>}
      {children}
    </li>
  );
}

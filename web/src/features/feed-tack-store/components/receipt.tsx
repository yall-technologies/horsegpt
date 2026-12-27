"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import { usd } from "@/lib/market/core";
import { PRINT } from "../config/limits";
import { saleTotal, type BoothSale } from "../domain/booth-queue";

const PAID = { cash: "Cash", check: "Check", other: "Another way" } as const;
const Line = ({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) => <div className={strong ? "flex justify-between gap-3 text-[18px] font-bold" : "flex justify-between gap-3"}><dt>{label}</dt><dd className="num">{usd(cents)}</dd></div>;

/** The receipt for a sale on this device. Made from what the device holds, so it shows and prints with no signal. */
export function Receipt({ sale, shop, note }: { sale: BoothSale; shop: string; note: string | null }) {
  const [open, setOpen] = useState(false);
  const { till } = sale, at = new Date(sale.soldAt);
  if (!open) return <Button type="button" icon="doc" onClick={() => setOpen(true)}>Show the receipt</Button>;
  return (
    <div className="grid min-w-0 basis-full gap-3">
      <style>{PRINT}</style>
      <article aria-label="Receipt" className="paper grid gap-2 rounded-[12px] border border-line bg-card p-4">
        <p className="text-[18px] font-bold long-text" data-no-translate>{shop}</p>
        <p className="text-[15px] text-muted">{at.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}</p>
        <ul className="grid gap-1 border-y border-line py-2">
          {sale.lines.map((l) => <li key={l.variant} className="flex justify-between gap-3"><span className="min-w-0 long-text">{l.qty} × {l.title}</span><span className="num">{usd(l.price_cents * l.qty)}</span></li>)}
        </ul>
        <dl className="grid gap-1">
          <Line label="Items" cents={saleTotal(sale.lines)} />
          {till && !till.exempt && <Line label="Sales tax" cents={till.taxCents} />}
          <Line label="Total" cents={sale.totalCents} strong />
        </dl>
        {till?.exempt && <p className="text-[15px]"><span>No sales tax:</span> {till.exempt}</p>}
        <p>{till?.account ? <><span>On the house account of</span> <span className="font-semibold">{till.account.name}</span></> : <><span>Paid:</span> <span>{PAID[sale.how]}</span></>}</p>
        {sale.buyer && !till?.account && <p className="text-[15px] long-text">{sale.buyer}</p>}
        {note && <p className="whitespace-pre-line border-t border-line pt-2 text-[15px] long-text" data-no-translate>{note}</p>}
      </article>
      <div className="no-print flex flex-wrap gap-2"><Button type="button" variant="primary" onClick={() => window.print()}>Print it</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Close the receipt</Button></div>
    </div>
  );
}

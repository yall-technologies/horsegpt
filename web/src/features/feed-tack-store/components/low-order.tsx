"use client";
import { useEffect, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { dollars } from "@core/forms/show";
import { linkFeed } from "../actions/link-feed";
import { orderFeed } from "../actions/order-feed";
import { priceLines } from "../actions/price-lines";
import { FIELD, QTY_MAX } from "../config/limits";
import { tidyLines, type Area } from "../domain/lines";
import type { Quote, Size } from "../domain/types";

export type LowLine = { variant: string; qty: number; title: string; item: string };
type Priced = { of: string; quote: Quote | null; problem: string | null };

/** What is running low, ready to send to the member's store. Nothing goes until they tap. */
export function LowOrder({ shop, lines, areas, pickup, account }: { shop: string; lines: LowLine[]; areas: Area[]; pickup: boolean; account: boolean }) {
  const [many, setMany] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.variant, String(l.qty)])));
  const [zone, setZone] = useState(pickup ? "" : areas[0]?.id ?? ""), [priced, setPriced] = useState<Priced | null>(null);
  const wanted = JSON.stringify(tidyLines(lines.map((l) => ({ variant: l.variant, qty: many[l.variant] ?? "0" })))), asked = `${wanted} ${zone}`;
  useEffect(() => {
    let gone = false;
    priceLines(shop, JSON.parse(wanted), zone || null)
      .then((r) => { if (!gone) setPriced({ ...r, of: asked }); })
      .catch(() => { if (!gone) setPriced({ of: asked, quote: null, problem: "The price didn't load. Check your signal and try again." }); });
    return () => { gone = true; };
  }, [shop, wanted, zone, asked]);
  const now = priced?.of === asked ? priced : null, total = now?.quote?.total_cents;
  return (
    <ActionForm action={orderFeed} submit={total === undefined ? "Send this order" : `Send this order, ${dollars(total)}`} hidden={{ shop, lines: wanted, seen: total === undefined ? "" : String(total) }}>
      <ul aria-label="Running low" className="grid gap-2">
        {lines.map((l) => (
          <li key={l.variant} className="flex flex-wrap items-end gap-3">
            <p className="min-w-0 flex-1 basis-40 long-text"><span className="font-semibold">{l.title}</span> <span className="text-[15px] text-muted">{`for ${l.item}`}</span></p>
            <label className="grid w-24 gap-1 text-[14.5px]">How many<TextInput type="number" inputMode="numeric" min={0} max={QTY_MAX} value={many[l.variant] ?? ""} onChange={(e) => setMany((m) => ({ ...m, [l.variant]: e.target.value }))} /></label>
          </li>
        ))}
      </ul>
      {areas.length > 0 && <Field label="How you get it" htmlFor="low-zone"><Select id="low-zone" name="zone" value={zone} onChange={(e) => setZone(e.target.value)}>{(pickup || !zone) && <option value="">Pick it up</option>}{areas.map((z) => <option key={z.id} value={z.id}>{`Delivered: ${z.name}, ${z.fee_cents ? dollars(z.fee_cents) : "free"}`}</option>)}</Select></Field>}
      {zone && <Field label="Address to bring it to" htmlFor="low-ship"><TextArea id="low-ship" name="ship_to" required maxLength={FIELD.long} autoComplete="street-address" /></Field>}
      {account && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="account" value="1" defaultChecked className="h-5 w-5 accent-teal" />Put it on my house account</label>}
      <p role="status" className={now?.problem ? "font-semibold" : "text-[15px] text-muted"}>{!now ? "Working out the total…" : now.problem ?? (now.quote && now.quote.tax_cents > 0 ? `Includes ${dollars(now.quote.tax_cents)} sales tax.` : "")}</p>
    </ActionForm>
  );
}
/** Ties one line of barn stock to what the store sells. */
export function LinkForm({ item, name, sizes, variant, qty }: { item: string; name: string; sizes: Pick<Size, "variant" | "title">[]; variant: string; qty: number }) {
  return (
    <ActionForm action={linkFeed} submit="Save" variant="secondary" hidden={{ item }}>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-2">
        <Field label={name} htmlFor={`link-${item}`}><Select id={`link-${item}`} name="variant" defaultValue={variant}><option value="">Not from this store</option>{sizes.map((s) => <option key={s.variant} value={s.variant}>{s.title}</option>)}</Select></Field>
        <Field label="How many" htmlFor={`lqty-${item}`}><TextInput id={`lqty-${item}`} name="qty" type="number" inputMode="numeric" min={1} max={QTY_MAX} defaultValue={qty} /></Field>
      </div>
    </ActionForm>
  );
}

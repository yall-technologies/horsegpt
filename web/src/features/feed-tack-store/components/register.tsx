"use client";
import { useState } from "react";
import { Button, ConfirmButton } from "@core/ui";
import { TEXT } from "@core/forms/read";
import { Field, TextInput } from "@/components/care/fields";
import { priceToCents, usd } from "@/lib/market/core";
import { BASKET_MAX_QTY } from "@features/marketplace";
import { MANY_ITEMS } from "../config/limits";
import { changeDue, lastSale, newSale, saleTotal, tryAgain, undoSale, type BoothHow, type BoothLine } from "../domain/booth-queue";
import { findItems, tillFor, type TillSetup } from "../domain/till";
import { useBoothSales } from "./booth-sync";
import { WaitingSales } from "./booth-waiting";
import { Receipt } from "./receipt";
import { TillBuyer, type Picked } from "./till-buyer";
import { TillLines } from "./till-lines";

export type BoothItem = { variant: string; title: string; price_cents: number; stock: number | null; taxed?: boolean; sku?: string | null };
const NOBODY: Picked = { account: "", charge: false, place: "", reason: "" };
const HOW: [BoothHow, string][] = [["cash", "Cash"], ["check", "Check"], ["other", "Another way"]];

/** The register. Works with no signal: each sale is kept on the device and sent when signal is back. `setup` is there for a store that uses CounterTop. */
export function Register({ shop, name, items, setup }: { shop: string; name: string; items: BoothItem[]; setup: TillSetup | null }) {
  const [lines, setLines] = useState<BoothLine[]>([]);
  const [how, setHow] = useState<BoothHow>("cash");
  const [given, setGiven] = useState("");
  const [buyer, setBuyer] = useState("");
  const [said, setSaid] = useState<{ words: string; change: number | null } | null>(null);
  const { sales, sending, sync, change } = useBoothSales(shop);
  const [picked, setPicked] = useState<Picked>(NOBODY);
  const [find, setFind] = useState("");
  const till = setup ? tillFor(setup, lines, picked) : undefined;
  const total = saleTotal(lines) + (till?.taxCents ?? 0);
  const cash = how === "cash" && !till?.account;
  const shown = findItems(items, find);
  const givenCents = given.trim() ? priceToCents(given) : null;
  const back = cash ? changeDue(total, givenCents) : null;
  const short = cash && givenCents !== null && givenCents < total;
  const last = lastSale(sales);

  const count = (item: Pick<BoothItem, "variant" | "title" | "price_cents" | "taxed">, by: number) => {
    setSaid(null);
    setLines((now) => {
      const at = now.find((l) => l.variant === item.variant);
      const qty = Math.min(BASKET_MAX_QTY, (at?.qty ?? 0) + by);
      if (qty <= 0) return now.filter((l) => l.variant !== item.variant);
      return at ? now.map((l) => (l === at ? { ...l, qty } : l)) : [...now, { variant: item.variant, qty, title: item.title, price_cents: item.price_cents, ...(item.taxed === undefined ? {} : { taxed: item.taxed }) }];
    });
  };

  async function finish() {
    if (!lines.length || short) return;
    const sale = newSale(shop, lines, how, buyer || (setup?.accounts.find((a) => a.id === picked.account)?.name ?? ""), crypto.randomUUID(), new Date(), till);
    if (!(await change(sale.offlineKey, sale))) { setSaid({ words: "This phone couldn't keep the sale. Write it down.", change: null }); return; }
    setLines([]);
    setGiven("");
    setBuyer("");
    setPicked((p) => ({ ...NOBODY, place: p.place }));
    setSaid({ words: "Sale kept.", change: back });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <div className="no-print grid min-w-0 gap-4">
      <WaitingSales sales={sales} sending={sending} send={() => void sync()} again={(s) => void change(s.offlineKey, tryAgain(s))} remove={(s) => void change(s.offlineKey, null)} />
      {items.length > MANY_ITEMS && (
        <Field label="Find a product, or scan its code" htmlFor="till-find">
          <TextInput id="till-find" type="search" autoComplete="off" value={find} onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => { const only = shown[0]; if (e.key === "Enter" && find.trim() && shown.length === 1 && only) { e.preventDefault(); count(only, 1); setFind(""); } }} />
        </Field>
      )}
      {!shown.length && <p>Nothing here has that name or code.</p>}

      <ul aria-label="Things to sell" className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {shown.map((i) => (
          <li key={i.variant} className="min-w-0">
            <button type="button" onClick={() => count(i, 1)} className="grid h-full min-h-20 w-full content-center gap-1 rounded-[14px] border-[1.5px] border-line bg-card p-3 text-left text-ink hover:bg-soft">
              <span className="font-semibold long-text">{i.title}</span>
              <span className="num">{usd(i.price_cents)}</span>
              {i.stock !== null && <span className="text-[14px] text-muted"><span>Left:</span> {i.stock}</span>}
            </button>
          </li>
        ))}
      </ul>

      <section aria-labelledby="booth-sale" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <h2 id="booth-sale" className="text-[19px]">This sale</h2>
        <TillLines lines={lines} count={count} />
        {setup && <TillBuyer setup={setup} picked={picked} total={total} pick={(p) => { setSaid(null); setPicked((now) => ({ ...now, ...p })); }} />}
        {till && lines.length > 0 && !till.exempt && <p><span>Sales tax</span> <span className="num">{usd(till.taxCents)}</span></p>}
        <p className="text-[22px] font-bold" aria-live="polite"><span>Total</span> <span className="num">{usd(total)}</span></p>
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="font-semibold">How they paid</legend>
          {picked.account && <label className="flex min-h-11 items-center gap-2"><input type="radio" name="how" checked={picked.charge} onChange={() => setPicked((p) => ({ ...p, charge: true }))} className="h-5 w-5 accent-teal" />Put it on their account</label>}
          {HOW.map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-2"><input type="radio" name="how" checked={how === k && !picked.charge} onChange={() => { setHow(k); setPicked((p) => ({ ...p, charge: false })); }} className="h-5 w-5 accent-teal" />{label}</label>
          ))}
        </fieldset>
        {cash && (
          <Field label="Cash given, in dollars" htmlFor="booth-given">
            <TextInput id="booth-given" inputMode="decimal" value={given} onChange={(e) => setGiven(e.target.value)} />
          </Field>
        )}
        <p aria-live="polite" className="font-semibold">
          {back !== null && lines.length > 0 && <><span>Change to give:</span> <span className="num">{usd(back)}</span></>}
          {short && <span>That isn&rsquo;t enough cash yet.</span>}
        </p>
        <Field label="Buyer's name or a note (not required)" htmlFor="booth-buyer"><TextInput id="booth-buyer" value={buyer} maxLength={TEXT.line} autoComplete="off" onChange={(e) => setBuyer(e.target.value)} /></Field>
        <div><Button type="button" variant="primary" disabled={!lines.length || short} onClick={() => void finish()}>Finish sale</Button></div>
        <p role="status" aria-live="polite" className={said ? "font-semibold" : "sr-only"}>
          {said && <><span>{said.words}</span>{said.change !== null && <> <span>Change to give:</span> <span className="num">{usd(said.change)}</span></>}</>}
        </p>
      </section>

      </div>
      {last && (
        <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-line bg-card p-4">
        <form className="no-print flex min-w-0 flex-1 flex-wrap items-center gap-3"
          onSubmit={(e) => { e.preventDefault(); setSaid({ words: "Sale undone.", change: null }); void change(last.offlineKey, undoSale(last)); }}>
          <p className="min-w-0 flex-1"><span>Last sale:</span> <span className="font-semibold num">{usd(last.totalCents)}</span></p>
          <ConfirmButton key={last.offlineKey} label="Undo last sale" confirmLabel="Yes, undo it" className="btn btn-secondary" />
        </form>
        <Receipt key={`receipt-${last.offlineKey}`} sale={last} shop={name} note={setup?.note ?? null} />
        </div>
      )}
    </div>
  );
}

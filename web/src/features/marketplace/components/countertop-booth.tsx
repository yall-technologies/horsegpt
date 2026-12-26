"use client";
import { useState } from "react";
import { Button, ConfirmButton, Icon } from "@core/ui";
import { Field, TextInput } from "@/components/care/fields";
import { priceToCents, usd } from "@/lib/market/core";
import { BASKET_MAX_QTY } from "../domain/basket-rules";
import { changeDue, lastSale, newSale, saleTotal, tryAgain, undoSale, type BoothHow, type BoothLine } from "../domain/booth-queue";
import { TEXT } from "../domain/form";
import { useBoothSales } from "./booth-sync";
import { WaitingSales } from "./booth-waiting";

export type BoothItem = { variant: string; title: string; price_cents: number; stock: number | null };
const HOW: [BoothHow, string][] = [["cash", "Cash"], ["check", "Check"], ["other", "Another way"]];

/** The booth register. Works with no signal: each sale is kept on the device and sent when signal is back. */
export function CounterTopBooth({ shop, items }: { shop: string; items: BoothItem[] }) {
  const [lines, setLines] = useState<BoothLine[]>([]);
  const [how, setHow] = useState<BoothHow>("cash");
  const [given, setGiven] = useState("");
  const [buyer, setBuyer] = useState("");
  const [said, setSaid] = useState<{ words: string; change: number | null } | null>(null);
  const { sales, sending, sync, change } = useBoothSales(shop);
  const total = saleTotal(lines);
  const givenCents = given.trim() ? priceToCents(given) : null;
  const back = how === "cash" ? changeDue(total, givenCents) : null;
  const short = how === "cash" && givenCents !== null && givenCents < total;
  const last = lastSale(sales);

  const count = (item: BoothItem, by: number) => {
    setSaid(null);
    setLines((now) => {
      const at = now.find((l) => l.variant === item.variant);
      const qty = Math.min(BASKET_MAX_QTY, (at?.qty ?? 0) + by);
      if (qty <= 0) return now.filter((l) => l.variant !== item.variant);
      return at ? now.map((l) => (l === at ? { ...l, qty } : l)) : [...now, { variant: item.variant, qty, title: item.title, price_cents: item.price_cents }];
    });
  };

  async function finish() {
    if (!lines.length || short) return;
    const sale = newSale(shop, lines, how, buyer, crypto.randomUUID(), new Date());
    if (!(await change(sale.offlineKey, sale))) { setSaid({ words: "This phone couldn't keep the sale. Write it down.", change: null }); return; }
    setLines([]);
    setGiven("");
    setBuyer("");
    setSaid({ words: "Sale kept.", change: back });
  }

  return (
    <div className="grid min-w-0 gap-4">
      <WaitingSales sales={sales} sending={sending} send={() => void sync()} again={(s) => void change(s.offlineKey, tryAgain(s))} remove={(s) => void change(s.offlineKey, null)} />

      <ul aria-label="Things to sell" className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {items.map((i) => (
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
        {!lines.length ? <p className="text-muted">Tap something above to add it.</p> : (
          <ul className="grid gap-2">
            {lines.map((l) => {
              const item = { variant: l.variant, title: l.title, price_cents: l.price_cents, stock: null };
              return (
                <li key={l.variant} className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 flex-1 basis-40 long-text">{l.title}</span>
                  <Button type="button" size="icon" aria-label={`One fewer ${l.title}`} onClick={() => count(item, -1)}>−</Button>
                  <span className="w-8 text-center font-semibold num">{l.qty}</span>
                  <Button type="button" size="icon" aria-label={`One more ${l.title}`} onClick={() => count(item, 1)}>+</Button>
                  <span className="w-24 text-right num">{usd(l.price_cents * l.qty)}</span>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Take out ${l.title}`} onClick={() => count(item, -l.qty)}><Icon name="trash" /></Button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="text-[22px] font-bold" aria-live="polite"><span>Total</span> <span className="num">{usd(total)}</span></p>
        <fieldset className="flex flex-wrap gap-x-5">
          <legend className="font-semibold">How they paid</legend>
          {HOW.map(([k, label]) => (
            <label key={k} className="flex min-h-11 items-center gap-2"><input type="radio" name="how" checked={how === k} onChange={() => setHow(k)} className="h-5 w-5 accent-teal" />{label}</label>
          ))}
        </fieldset>
        {how === "cash" && (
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

      {last && (
        <form className="flex flex-wrap items-center gap-3 rounded-[16px] border border-line bg-card p-4"
          onSubmit={(e) => { e.preventDefault(); setSaid({ words: "Sale undone.", change: null }); void change(last.offlineKey, undoSale(last)); }}>
          <p className="min-w-0 flex-1"><span>Last sale:</span> <span className="font-semibold num">{usd(last.totalCents)}</span></p>
          <ConfirmButton key={last.offlineKey} label="Undo last sale" confirmLabel="Yes, undo it" className="btn btn-secondary" />
        </form>
      )}
    </div>
  );
}

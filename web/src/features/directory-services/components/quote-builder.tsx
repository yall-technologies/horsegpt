"use client";
import { useState } from "react";
import { Button } from "@core/ui/button";
import { dollarsToCents, priceText } from "@/lib/booking-core";
import { linesTotal } from "../domain/form-parts";
import type { BizService, Quote } from "../domain/types";
import { AreaField, TextField } from "./fields";

type Line = { id: number; what: string; qty: string; price: string };
const WHAT_MAX = 160, NOTE_MAX = 2000, WHEN_MAX = 120, CENTS = 100, LINES_AT_MOST = 30;
const dollars = (cents: number | null) => (cents === null ? "" : String(cents / CENTS));

/** Price rows with a running total. One tap adds a service from the page's own price list or a saved answer. */
export function QuoteBuilder({ services, replies, start }: { services: BizService[]; replies: string[]; start: Quote | null }) {
  const [lines, setLines] = useState<Line[]>(start?.lines.map((l, id) => ({ id, what: l.what, qty: String(l.qty), price: dollars(l.cents) })) ?? [{ id: 0, what: "", qty: "1", price: "" }]);
  const [note, setNote] = useState(start?.note ?? "");
  const add = (what = "", price = "") => setLines((all) => {
    const next = { id: Math.max(-1, ...all.map((l) => l.id)) + 1, what, qty: "1", price }, blank = all.findIndex((l) => !l.what && !l.price);
    return what && blank >= 0 ? all.map((l, i) => (i === blank ? { ...next, id: l.id } : l)) : [...all, next];
  });
  const set = (id: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const total = linesTotal(lines.map((l) => { const c = dollarsToCents(l.price); return { what: l.what, qty: Number(l.qty) || 0, cents: typeof c === "number" ? c : 0 }; }));
  return (
    <>
      {services.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Add from your price list">{services.map((s) => <Button key={s.id} size="sm" icon="plus" onClick={() => add(s.name, dollars(s.price_cents))}>{s.name}</Button>)}</div>}
      <ul className="grid gap-3" aria-label="Price lines">
        {lines.map((l, i) => (
          <li key={l.id} className="grid grid-cols-[1fr_1fr] gap-2 border-b border-line pb-3 sm:grid-cols-[1fr_5rem_8rem_auto] sm:items-end">
            <TextField label={`Line ${i + 1}`} name="what" value={l.what} maxLength={WHAT_MAX} onChange={(e) => set(l.id, { what: e.target.value })} className="max-sm:col-span-2" />
            <TextField label="How many" name="qty" inputMode="numeric" value={l.qty} onChange={(e) => set(l.id, { qty: e.target.value })} />
            <TextField label="Price each ($)" name="price" inputMode="decimal" value={l.price} onChange={(e) => set(l.id, { price: e.target.value })} />
            {lines.length > 1 && <Button variant="ghost" icon="trash" aria-label={`Remove line ${i + 1}`} onClick={() => setLines((all) => all.filter((x) => x.id !== l.id))} />}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-2">{lines.length < LINES_AT_MOST && <Button size="sm" icon="plus" onClick={() => add()}>Add a line</Button>}<p className="text-[19px]">Total <strong className="num">{total ? priceText(total) : "$0"}</strong></p></div>
      {replies.length > 0 && <div className="flex flex-wrap gap-2" role="group" aria-label="Your saved answers">{replies.map((r) => <Button key={r} size="sm" onClick={() => setNote((n) => (n ? `${n}\n${r}` : r))} className="max-w-full text-left long-text">{r}</Button>)}</div>}
      <AreaField label="Note" optional name="note" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2"><TextField label="When you can do it" optional name="when_text" maxLength={WHEN_MAX} defaultValue={start?.when_text ?? ""} placeholder="Any morning next week" /><TextField label="Good until" optional name="good_until" type="date" /></div>
    </>
  );
}

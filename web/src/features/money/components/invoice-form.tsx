"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { HorseOptions } from "@/components/horses/horse-options";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { saveInvoice } from "../actions/invoice-save";
import { INVOICE } from "../config/invoice-limits";
import { WORDS } from "../config/money-limits";
import { inBook, type HorseChoice } from "../domain/book";
import { dollars } from "../domain/dollars";
import { lineCents, priceFrom, qtyFrom } from "../domain/invoice";

export type FormLine = { key: string; words: string; qty: string; price: string; horse: string; source: string; expense: string; visit: string };
export type Pullable = { expense: string; words: string; price: string; horse: string; cents: number; day: string };
export type FormStart = { id: string; kind: "invoice" | "estimate"; client: string; due: string; notes: string; lines: FormLine[] };

const blank = (key: string): FormLine => ({ key, words: "", qty: "1", price: "", horse: "", source: "other", expense: "", visit: "" });

/** A new invoice or estimate, or a draft being changed. */
export function InvoiceForm({ barn, bookKey, start, team, clients, horses, pullable }: {
  barn: string; bookKey: string; start: FormStart; team: { id: string; name: string }[]; clients: { id: string; name: string }[]; horses: HorseChoice[]; pullable: Pullable[];
}) {
  const id = useId();
  const router = useRouter();
  const [kind, setKind] = useState(start.kind);
  const [client, setClient] = useState(start.client);
  const [lines, setLines] = useState<FormLine[]>(start.lines.length ? start.lines : [blank("new-0")]);
  const [made, setMade] = useState(1);
  const { result, pending, onSubmit } = useSubmit(saveInvoice, (r) => {
    const saved = (r as { id?: string }).id;
    if (saved) router.push(inBook(`/money/invoices/${saved}`, { key: bookKey }));
  });
  const set = (key: string, patch: Partial<FormLine>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const add = (line: Partial<FormLine>) => {
    setMade(made + 1);
    setLines((all) => [...all.filter((l) => !line.expense || l.words || l.price), { ...blank(`new-${made}`), ...line }]);
  };
  const cents = (l: FormLine) => { const q = qtyFrom(l.qty); const p = priceFrom(l.price); return q === null || p === null ? 0 : lineCents(q, p); };
  const left = kind === "invoice" ? pullable.filter((p) => !lines.some((l) => l.expense === p.expense)) : [];
  const chosen = client || (team[0] ? `u:${team[0].id}` : clients[0] ? `c:${clients[0].id}` : "");
  return (
    <form onSubmit={onSubmit} aria-label="Invoice" className="grid gap-5">
      <input type="hidden" name="barn" value={barn} />
      <input type="hidden" name="invoice" value={start.id} />
      <div className="grid gap-4 sm:grid-cols-2">
        {start.id ? <input type="hidden" name="kind" value={kind} /> : (
          <Field label="What this is" htmlFor={`${id}-kind`}>
            <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value === "estimate" ? "estimate" : "invoice")}>
              <option value="invoice">Invoice</option>
              <option value="estimate">Estimate</option>
            </Select>
          </Field>
        )}
        <Field label="Who it is for" htmlFor={`${id}-client`}>
          <Select id={`${id}-client`} name="client" value={chosen} onChange={(e) => setClient(e.target.value)}>
            {!chosen && <option value="">Add a client first</option>}
            {team.length > 0 && <optgroup label="On your barn team">{team.map((c) => <option key={c.id} value={`u:${c.id}`}>{c.name}</option>)}</optgroup>}
            {clients.length > 0 && <optgroup label="Without an account">{clients.map((c) => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>}
          </Select>
        </Field>
      </div>

      <div className="grid gap-3">
        <h2 className="text-[19px]">Lines</h2>
        {lines.map((l, n) => (
          <fieldset key={l.key} className="grid min-w-0 gap-3 rounded-[16px] border border-line bg-card p-4" data-testid="line">
            <legend className="px-1 font-semibold"><span>Line</span> <span>{n + 1}</span></legend>
            <input type="hidden" name="line_source" value={l.source} />
            <input type="hidden" name="line_expense" value={l.expense} />
            <input type="hidden" name="line_visit" value={l.visit} />
            <Field label="What it is" htmlFor={`${id}-${l.key}-w`}><TextInput id={`${id}-${l.key}-w`} name="line_words" value={l.words} maxLength={INVOICE.words} autoComplete="off" onChange={(e) => set(l.key, { words: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="How many" htmlFor={`${id}-${l.key}-q`}><TextInput id={`${id}-${l.key}-q`} name="line_qty" inputMode="decimal" value={l.qty} maxLength={INVOICE.qtyBox} onChange={(e) => set(l.key, { qty: e.target.value })} /></Field>
              <Field label="Price each ($)" htmlFor={`${id}-${l.key}-p`}><TextInput id={`${id}-${l.key}-p`} name="line_price" inputMode="decimal" value={l.price} maxLength={WORDS.amount} autoComplete="off" onChange={(e) => set(l.key, { price: e.target.value })} /></Field>
              <Field label="Horse" htmlFor={`${id}-${l.key}-h`}>
                <Select id={`${id}-${l.key}-h`} name="line_horse" value={l.horse} onChange={(e) => set(l.key, { horse: e.target.value })}>
                  <option value="">No horse</option>
                  <HorseOptions horses={horses} />
                </Select>
              </Field>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="num font-semibold">{dollars(cents(l))}</span>
              {lines.length > 1 && <Button size="sm" variant="secondary" onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))} aria-label={`Remove line ${n + 1}`}>Remove line</Button>}
            </div>
          </fieldset>
        ))}
        <div><Button size="sm" icon="plus" onClick={() => add({})}>Add a line</Button></div>
      </div>

      {left.length > 0 && (
        <section aria-labelledby={`${id}-bill`} className="grid gap-2 rounded-[16px] border border-line bg-side p-4">
          <h2 id={`${id}-bill`} className="text-[17px]">Expenses to bill, not on an invoice yet</h2>
          <ul className="grid gap-2">
            {left.map((p) => (
              <li key={p.expense} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="long-text min-w-0 flex-1 basis-40">{p.words}<span className="block text-[14.5px] text-muted">{p.day}</span></span>
                <span className="num">{dollars(p.cents)}</span>
                <Button size="sm" onClick={() => add({ words: p.words, price: p.price, horse: p.horse, source: "expense", expense: p.expense })} aria-label={`Put on this invoice: ${p.words}`}>Put on this invoice</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="flex items-baseline justify-between gap-3 border-t border-line pt-3 text-[20px] font-semibold" aria-live="polite">
        <span>Total</span><span className="num" data-testid="total">{dollars(lines.reduce((sum, l) => sum + cents(l), 0))}</span>
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pay by" htmlFor={`${id}-due`} hint="Leave empty to give them the usual time to pay, counted from the day you send it.">
          <TextInput id={`${id}-due`} name="due" type="date" defaultValue={start.due} aria-describedby={`${id}-due-hint`} />
        </Field>
        <Field label="Note to the client" htmlFor={`${id}-notes`} hint="Don't put bank or card numbers here.">
          <TextArea id={`${id}-notes`} name="notes" defaultValue={start.notes} maxLength={WORDS.notes} aria-describedby={`${id}-notes-hint`} />
        </Field>
      </div>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save draft"}</Button></div>
      <Note r={result} />
    </form>
  );
}

"use client";
import { type ReactNode, useMemo, useState } from "react";
import { deleteItemAction, receiveAction, recountAction, saveItemAction, type Result } from "@/app/(app)/barn/stock/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { unitWord } from "@/lib/unit-words";
import { STOCK_KINDS, STOCK_LABEL } from "@/lib/barn-shared";
import { runOutOn, shoppingList, shoppingText, reorderPoint, needsReorder } from "@/lib/inventory-math";
import type { Item } from "@/lib/data/inventory";
import { FormDialog, Note } from "./kit";

const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US");
const money = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Feed, hay, supply and medicine stock: days left from the feed plans, reorder point, shopping list, deliveries, counts, price, lot and expiry. */
export function StockBoard({ items, today, slots = {} }: { items: Item[]; today: string; slots?: Record<string, ReactNode> }) {
  const [note, setNote] = useState<Result | null>(null);
  const [mode, setMode] = useState<{ kind: "edit"; item: Item | null } | { kind: "receive"; item: Item } | { kind: "count"; item: Item } | null>(null);
  const [filter, setFilter] = useState("");
  const [target, setTarget] = useState(30);
  const [copied, setCopied] = useState("");
  const shown = items.filter((i) => !filter || i.kind === filter);
  const list = useMemo(() => shoppingList(items.map((i) => ({ id: i.id, name: i.name, unit: i.unit, onHand: i.onHand, perDay: i.perDay, reorderDays: i.reorderDays, packSize: i.pack, price: i.price, vendor: i.vendor })), target), [items, target]);
  const listCost = list.reduce((s, l) => s + (l.cost ?? 0), 0);
  const monthly = items.reduce((s, i) => s + (i.monthCost ?? 0), 0);
  const lowIds = new Set(list.map((l) => l.id));
  const expired = items.filter((i) => i.expiry.state === "expired" || i.expiry.state === "soon").sort((a, b) => (a.expiry.days ?? 0) - (b.expiry.days ?? 0));
  const text = shoppingText(list);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied("Copied. Paste it into a text or note."); } catch { setCopied("Couldn't copy. Select the list and copy it."); } };
  const share = async () => { try { if (navigator.share) await navigator.share({ title: "Barn shopping list", text }); else await copy(); } catch { /* closed the share sheet */ } };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" icon="plus" onClick={() => setMode({ kind: "edit", item: null })} className="max-md:w-full">Add stock</Button>
        {items.length > 0 && (
          <div className="min-w-[10rem] max-md:w-full"><label htmlFor="st-filter" className="sr-only">Show</label>
            <Select id="st-filter" value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">Everything</option>{STOCK_KINDS.map((k) => <option key={k} value={k}>{STOCK_LABEL[k]}</option>)}</Select></div>
        )}
      </div>
      <Note r={note} />

      {expired.length > 0 && (
        <section role="alert" aria-label="Expiry dates" className="grid gap-2 rounded-[16px] border border-error-line bg-error-soft p-4">
          <h2 className="flex items-center gap-2 text-[18px]"><Icon name="alert" />Expired or expiring soon</h2>
          <ul className="grid gap-1">{expired.map((i) => <li key={i.id} className="long-text text-[16px]"><span className="font-semibold">{i.name}</span>: {i.expiry.state === "expired" ? `expired ${longDate(i.exp!)}. Do not use it.` : `expires ${longDate(i.exp!)} (${i.expiry.days} day${i.expiry.days === 1 ? "" : "s"})`}</li>)}</ul>
        </section>
      )}

      {list.length > 0 && (
        <section aria-labelledby="h-shop" className="grid gap-3 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 id="h-shop" className="flex items-center gap-2 text-[18px]"><Icon name="alert" />Shopping list: time to order</h2>
          <div className="max-w-xs"><Field label="Buy enough for how many days" htmlFor="st-target"><TextInput id="st-target" type="number" inputMode="numeric" min={7} max={120} value={target} onChange={(e) => setTarget(Math.max(7, Math.min(120, Number(e.target.value) || 30)))} /></Field></div>
          <ul className="grid gap-1.5">
            {list.map((l) => (
              <li key={l.id} className="long-text text-[16px]"><span className="font-semibold">{l.name}</span>: buy {num(l.buy)}{l.unit ? ` ${unitWord(l.buy, l.unit)}` : ""}{l.packs ? ` (${l.packs} pack${l.packs === 1 ? "" : "s"})` : ""}{l.cost != null ? `, about ${money(l.cost)}` : ""} <span className="text-muted">({l.why}{l.vendor ? `, from ${l.vendor}` : ""})</span></li>
            ))}
          </ul>
          {listCost > 0 && <p className="num font-semibold">Total about {money(listCost)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon="copy" onClick={copy}>Copy list</Button>
            <Button size="sm" icon="share" onClick={share}>Share list</Button>
          </div>
          {copied && <p role="status" className="text-[15.5px]">{copied}</p>}
        </section>
      )}

      {items.length === 0 ? (
        <EmptyState icon="database" title="No stock yet" body="Add hay, grain, bedding, supplements and medicines with how much you have. Days left are worked out from your feed plans, and you get a shopping list before you run out.">
          <Button variant="primary" onClick={() => setMode({ kind: "edit", item: null })}>Add stock</Button>
        </EmptyState>
      ) : (
        <>
          {monthly > 0 && <p className="num text-[16px]">Estimated cost: <span className="font-semibold">{money(monthly)} a month</span> for the items with a price and a daily use.</p>}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((s) => {
              const low = needsReorder(s.onHand, s.perDay, s.reorderDays) && (s.perDay != null || s.onHand <= 0);
              const out = runOutOn(today, s.daysLeft);
              const rp = reorderPoint(s.perDay, s.reorderDays);
              return (
                <li key={s.id} id={s.id} className="grid scroll-mt-24 content-start gap-1.5 rounded-[16px] border border-line bg-card p-4" aria-label={s.name}>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-[17px] long-text">{s.name}</h2>
                      <p className="text-[15px] text-muted">{STOCK_LABEL[s.kind] ?? s.kind}{s.vendor ? ` · ${s.vendor}` : ""}</p>
                    </div>
                    {s.expiry.state === "expired" ? <Badge tone="danger">Expired</Badge> : s.expiry.state === "soon" ? <Badge tone="warn">Expires soon</Badge> : null}
                    {low || lowIds.has(s.id) ? <Badge tone="warn"><Icon name="alert" size={14} />Low</Badge> : s.daysLeft != null ? <Badge tone="ok">OK</Badge> : null}
                  </div>
                  <p className="num text-[22px] font-bold">{num(s.onHand)}<span className="ml-1 text-[16px] font-normal text-muted">{unitWord(s.onHand, s.unit)} on hand</span></p>
                  <p className="text-[16px]">
                    {s.onHand <= 0 ? "Out" : s.daysLeft == null ? "Add a daily use to see days left" : `About ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left`}
                    {out && s.onHand > 0 ? `, runs out about ${longDate(out)}` : ""}
                  </p>
                  <p className="text-[15.5px] text-muted long-text">
                    {s.perDay != null ? `Uses ${num(s.perDay)}${s.unit ? ` ${unitWord(s.perDay, s.unit)}` : ""} a day` : "No daily use set"}
                    {s.useFeed && s.feedUse != null ? ` (feed plans ${num(s.feedUse)}${s.manualUse ? ` + typed ${num(s.manualUse)}` : ""})` : ""}
                    {s.useFeed && s.feedUse == null ? " (no feed plan lines match this name)" : ""}
                    {s.feedSkipped > 0 ? `. ${s.feedSkipped} feed line${s.feedSkipped === 1 ? "" : "s"} in a different unit left out` : ""}
                    {rp != null ? `. Reorder at ${num(rp)}` : ""}
                  </p>
                  {(s.price != null || s.monthCost != null) && <p className="num text-[15.5px]">{s.price != null ? `${money(s.price)} per ${unitWord(1, s.unit) || "unit"}` : ""}{s.monthCost != null ? ` · ${money(s.monthCost)} a month` : ""}</p>}
                  {(s.lot || s.exp) && <p className="text-[15.5px] text-muted">{s.lot ? `Lot ${s.lot}` : ""}{s.lot && s.exp ? " · " : ""}{s.exp ? `Expires ${longDate(s.exp)}` : ""}</p>}
                  {s.counts.length > 0 && (
                    <details className="text-[15.5px]">
                      <summary className="cursor-pointer text-muted">Count history ({s.counts.length})</summary>
                      <ul className="num mt-1 grid gap-0.5">{[...s.counts].reverse().map(([d, q]) => <li key={d}>{longDate(d)}: {num(q)}</li>)}</ul>
                      {s.countUse != null && <p className="mt-1 text-muted">Counts show about {num(s.countUse)} used a day.</p>}
                    </details>
                  )}
                  {s.notes && <p className="text-[15px] text-muted long-text">{s.notes}</p>}
                  {slots[s.id]}
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" icon="plus" onClick={() => setMode({ kind: "receive", item: s })} aria-label={`Receive a delivery of ${s.name}`}>Delivery</Button>
                    <Button size="sm" variant="ghost" icon="check" onClick={() => setMode({ kind: "count", item: s })} aria-label={`Count ${s.name}`}>Count</Button>
                    <Button size="sm" variant="ghost" icon="pencil" onClick={() => setMode({ kind: "edit", item: s })} aria-label={`Edit ${s.name}`}>Edit</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <FormDialog open={mode?.kind === "edit"} onClose={() => setMode(null)} title={mode?.kind === "edit" && mode.item ? "Change stock" : "Add stock"}
        action={saveItemAction} submitLabel={mode?.kind === "edit" && mode.item ? "Save changes" : "Add stock"} onDone={(r) => { setNote(r); setMode(null); }}
        deleteLabel="Delete" onDelete={mode?.kind === "edit" && mode.item ? () => deleteItemAction(mode.item!.id) : undefined}>
        {mode?.kind === "edit" && <StockFields s={mode.item} />}
      </FormDialog>
      <FormDialog open={mode?.kind === "receive"} onClose={() => setMode(null)} title={mode?.kind === "receive" ? `Delivery: ${mode.item.name}` : "Delivery"}
        action={receiveAction} submitLabel="Add to stock" onDone={(r) => { setNote(r); setMode(null); }}>
        {mode?.kind === "receive" && <ReceiveFields s={mode.item} />}
      </FormDialog>
      <FormDialog open={mode?.kind === "count"} onClose={() => setMode(null)} title={mode?.kind === "count" ? `Count: ${mode.item.name}` : "Count"}
        action={recountAction} submitLabel="Save count" onDone={(r) => { setNote(r); setMode(null); }}>
        {mode?.kind === "count" && (
          <>
            <input type="hidden" name="id" value={mode.item.id} />
            <Field label={`How many ${unitWord(0, mode.item.unit)} are there now`.replace("  ", " ")} htmlFor="ct-qty" hint={`The list says ${num(mode.item.onHand)}. Counts are kept so you can see how fast you really use it.`}>
              <TextInput id="ct-qty" name="qty" type="number" inputMode="decimal" min={0} step="any" required autoFocus aria-describedby="ct-qty-hint" />
            </Field>
          </>
        )}
      </FormDialog>
    </div>
  );
}

function StockFields({ s }: { s: Item | null }) {
  return (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name" htmlFor="st-name" hint="Use the same words as in the feed plan (for example Coastal hay) so days left count the feed plans."><TextInput id="st-name" name="name" required maxLength={120} defaultValue={s?.name ?? ""} placeholder="For example: Coastal hay" aria-describedby="st-name-hint" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind" htmlFor="st-kind"><Select id="st-kind" name="kind" defaultValue={s?.kind ?? "hay"}>{STOCK_KINDS.map((k) => <option key={k} value={k}>{STOCK_LABEL[k]}</option>)}</Select></Field>
        <Field label="Counted in" htmlFor="st-unit"><TextInput id="st-unit" name="unit" maxLength={20} defaultValue={s?.unit ?? ""} placeholder="lb, bales, tubes" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="On hand" htmlFor="st-on"><TextInput id="st-on" name="on_hand" type="number" inputMode="decimal" min={0} step="any" required defaultValue={s?.onHand ?? ""} /></Field>
        <Field label="Use per day by hand" htmlFor="st-use" hint="Counted along with the feed plans if ticked below"><TextInput id="st-use" name="use" type="number" inputMode="decimal" min={0} step="any" defaultValue={s?.manualUse ?? ""} aria-describedby="st-use-hint" /></Field>
      </div>
      <label className="flex min-h-12 cursor-pointer items-center gap-2 text-[16px]"><input type="checkbox" name="useFeed" className="h-5 w-5" defaultChecked={s?.useFeed ?? true} />Also count what the feed plans use each day</label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Reorder when days left is" htmlFor="st-re" hint="0 to 365"><TextInput id="st-re" name="reorder" type="number" inputMode="numeric" min={0} max={365} defaultValue={s?.reorderDays ?? 7} aria-describedby="st-re-hint" /></Field>
        <Field label="Pack size" htmlFor="st-pack" hint="For example 50 for a 50 lb bag"><TextInput id="st-pack" name="pack" type="number" inputMode="decimal" min={0} step="any" defaultValue={s?.pack ?? ""} aria-describedby="st-pack-hint" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price per unit ($)" htmlFor="st-price"><TextInput id="st-price" name="price" type="number" inputMode="decimal" min={0} step="any" defaultValue={s?.price ?? ""} /></Field>
        <Field label="Bought from" htmlFor="st-vendor"><TextInput id="st-vendor" name="vendor" maxLength={30} defaultValue={s?.vendor ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lot number" htmlFor="st-lot"><TextInput id="st-lot" name="lot" maxLength={30} defaultValue={s?.lot ?? ""} /></Field>
        <Field label="Expires" htmlFor="st-exp" hint="Medicines go on the calendar"><TextInput id="st-exp" name="exp" type="date" defaultValue={s?.exp ?? ""} aria-describedby="st-exp-hint" /></Field>
      </div>
      <Field label="Notes (optional)" htmlFor="st-notes" hint="About 250 characters: the price, lot and counts share the same space"><TextArea id="st-notes" name="notes" maxLength={300} rows={2} defaultValue={s?.notes ?? ""} aria-describedby="st-notes-hint" /></Field>
    </>
  );
}

function ReceiveFields({ s }: { s: Item }) {
  return (
    <>
      <input type="hidden" name="id" value={s.id} />
      <Field label={`How much came in${s.unit ? ` (${s.unit})` : ""}`} htmlFor="rc-qty"><TextInput id="rc-qty" name="qty" type="number" inputMode="decimal" min={0} step="any" required autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Price per unit ($)" htmlFor="rc-price" hint="Or the total below"><TextInput id="rc-price" name="price" type="number" inputMode="decimal" min={0} step="any" defaultValue={s.price ?? ""} aria-describedby="rc-price-hint" /></Field>
        <Field label="Total bill ($)" htmlFor="rc-total"><TextInput id="rc-total" name="total" type="number" inputMode="decimal" min={0} step="any" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lot number" htmlFor="rc-lot"><TextInput id="rc-lot" name="lot" maxLength={30} /></Field>
        <Field label="Expires" htmlFor="rc-exp"><TextInput id="rc-exp" name="exp" type="date" /></Field>
      </div>
      <Field label="Bought from" htmlFor="rc-vendor"><TextInput id="rc-vendor" name="vendor" maxLength={30} defaultValue={s.vendor ?? ""} /></Field>
      <label className="flex min-h-12 cursor-pointer items-center gap-2 text-[16px]"><input type="checkbox" name="expense" className="h-5 w-5" />Also save the bill as an expense</label>
    </>
  );
}

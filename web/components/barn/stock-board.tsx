"use client";
import { useState } from "react";
import { deleteStockAction, saveStockAction, type ActionResult } from "@/app/(app)/barn/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Badge, Button, EmptyState, Icon } from "@/components/ui";
import { STOCK_KINDS, STOCK_LABEL, isLow, leftWords, type Stock } from "@/lib/barn-shared";
import { FormDialog, Note } from "./kit";

/** Feed, hay and supply stock with low-stock warnings (days left = on hand / use per day). */
export function StockBoard({ items }: { items: Stock[] }) {
  const [note, setNote] = useState<ActionResult | null>(null);
  const [editing, setEditing] = useState<Stock | "new" | null>(null);
  const low = items.filter(isLow).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
  const num = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en-US");
  return (
    <div className="grid gap-5">
      <div><Button variant="primary" icon="plus" onClick={() => setEditing("new")} className="max-md:w-full">Add stock</Button></div>
      <Note r={note} />
      {low.length > 0 && (
        <section role="alert" aria-label="Running low" className="grid gap-2 rounded-[16px] border border-gold-line bg-gold-soft p-4">
          <h2 className="flex items-center gap-2 text-[18px]"><Icon name="alert" />Running low: time to order</h2>
          <ul className="grid gap-1">
            {low.map((s) => <li key={s.id} className="long-text"><span className="font-semibold">{s.name}</span>: {leftWords(s).toLowerCase()} ({num(s.onHand)}{s.unit ? ` ${s.unit}` : ""} on hand)</li>)}
          </ul>
        </section>
      )}
      {items.length === 0 ? (
        <EmptyState icon="database" title="No stock yet" body="Add hay, grain, bedding and supplements with how much you have and how much you use a day. You get a warning before you run out.">
          <Button variant="primary" onClick={() => setEditing("new")}>Add stock</Button>
        </EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {items.map((s) => (
            <li key={s.id} className="grid content-start gap-1.5 rounded-[16px] border border-line bg-card p-4" aria-label={s.name}>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h2 className="text-[17px] long-text">{s.name}</h2>
                  <p className="text-[14.5px] text-muted">{STOCK_LABEL[s.kind] ?? s.kind}</p>
                </div>
                {isLow(s) ? <Badge tone="warn"><Icon name="alert" size={14} />Low</Badge> : s.daysLeft != null ? <Badge tone="ok">OK</Badge> : null}
              </div>
              <p className="num text-[22px] font-bold">{num(s.onHand)}<span className="ml-1 text-[15px] font-normal text-muted">{s.unit ?? ""} on hand</span></p>
              <p className="text-[15px]">{leftWords(s)}{s.usePerDay != null ? ` · uses ${num(s.usePerDay)}${s.unit ? ` ${s.unit}` : ""} a day` : ""}</p>
              {s.notes && <p className="text-[15px] text-muted long-text">{s.notes}</p>}
              <Button size="sm" variant="ghost" icon="pencil" onClick={() => setEditing(s)} className="justify-self-start" aria-label={`Edit ${s.name}`}>Edit</Button>
            </li>
          ))}
        </ul>
      )}
      <FormDialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" || editing === null ? "Add stock" : "Change stock"}
        action={saveStockAction} submitLabel={editing === "new" || editing === null ? "Add stock" : "Save changes"} onDone={(r) => { setNote(r); setEditing(null); }}
        deleteLabel="Delete" onDelete={editing && editing !== "new" ? () => deleteStockAction(editing.id) : undefined}>
        {editing !== null && <StockFields s={editing === "new" ? null : editing} />}
      </FormDialog>
    </div>
  );
}

function StockFields({ s }: { s: Stock | null }) {
  return (
    <>
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Name" htmlFor="st-name"><TextInput id="st-name" name="name" required maxLength={120} defaultValue={s?.name ?? ""} placeholder="For example: Coastal hay" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind" htmlFor="st-kind"><Select id="st-kind" name="kind" defaultValue={s?.kind ?? "hay"}>{STOCK_KINDS.map((k) => <option key={k} value={k}>{STOCK_LABEL[k]}</option>)}</Select></Field>
        <Field label="Counted in" htmlFor="st-unit"><TextInput id="st-unit" name="unit" maxLength={20} defaultValue={s?.unit ?? ""} placeholder="bales, bags, lb" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="On hand" htmlFor="st-on"><TextInput id="st-on" name="on_hand" type="number" inputMode="decimal" min={0} step="any" required defaultValue={s?.onHand ?? ""} /></Field>
        <Field label="Use per day" htmlFor="st-use" hint="For days left"><TextInput id="st-use" name="use" type="number" inputMode="decimal" min={0} step="any" defaultValue={s?.usePerDay ?? ""} /></Field>
      </div>
      <Field label="Warn me when days left is" htmlFor="st-re" hint="Days, 0 to 365"><TextInput id="st-re" name="reorder" type="number" inputMode="numeric" min={0} max={365} defaultValue={s?.reorderDays ?? 7} /></Field>
      <Field label="Notes (optional)" htmlFor="st-notes"><TextArea id="st-notes" name="notes" maxLength={500} rows={2} defaultValue={s?.notes ?? ""} /></Field>
    </>
  );
}

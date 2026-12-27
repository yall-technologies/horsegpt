"use client";
import { useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox, dollars } from "@core/forms/show";
import { Button, Icon } from "@core/ui";
import { saveRepeat } from "../actions/save-repeat";
import { EVERY, everyWords, FIELD, QTY_MAX, REPEAT_START } from "../config/limits";
import { tidyLines, type Area } from "../domain/lines";
import type { Repeat, Size } from "../domain/types";

export type RepeatChoices = { shop: string; sizes: Pick<Size, "variant" | "title" | "price_cents">[]; areas: Area[]; pickup: boolean; account: boolean; adult: boolean; timer: boolean; next: string };
const tick = "h-5 w-5 accent-teal", check = "flex min-h-12 items-center gap-3";

/** An order a member sends again and again: what, how often, and how they get it. */
export function RepeatForm({ c, x }: { c: RepeatChoices; x?: Repeat }) {
  const at = x?.id ?? "new";
  const [rows, setRows] = useState(() => (x?.lines ?? [{ variant: "", qty: 1 }]).map((l, i) => ({ key: String(i), variant: l.variant, qty: String(l.qty) })));
  const [auto, setAuto] = useState(x?.auto ?? false), [zone, setZone] = useState(x?.zone_id ?? (c.pickup ? "" : c.areas[0]?.id ?? ""));
  const edit = (key: string, p: Partial<{ variant: string; qty: string }>) => setRows((all) => all.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const every = x?.every_days ?? REPEAT_START;
  return (
    <ActionForm action={saveRepeat} submit="Save repeat order" hidden={{ shop: c.shop, lines: JSON.stringify(tidyLines(rows)), ...(x ? { repeat: x.id } : {}) }} className="gap-4">
      <Field label="Name it" htmlFor={`rname-${at}`}><TextInput id={`rname-${at}`} name="name" required maxLength={FIELD.name} defaultValue={x?.name} placeholder="Monthly grain" /></Field>
      <ul aria-label="What to order" className="grid gap-3">
        {rows.map((r, i) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-end gap-2">
            <label className="grid min-w-0 gap-1"><span className="font-semibold">Product</span>
              <Select value={r.variant} required onChange={(e) => edit(r.key, { variant: e.target.value })}><option value="">Pick one</option>{!c.sizes.some((s) => s.variant === r.variant) && r.variant && <option value={r.variant}>No longer sold</option>}{c.sizes.map((s) => <option key={s.variant} value={s.variant}>{`${s.title}, ${dollars(s.price_cents)}`}</option>)}</Select></label>
            <label className="grid gap-1"><span className="font-semibold">How many</span><TextInput type="number" inputMode="numeric" min={1} max={QTY_MAX} required value={r.qty} onChange={(e) => edit(r.key, { qty: e.target.value })} /></label>
            {rows.length > 1 && <Button type="button" variant="ghost" size="icon" aria-label={`Take out line ${i + 1}`} onClick={() => setRows((all) => all.filter((o) => o.key !== r.key))}><Icon name="trash" /></Button>}
          </li>
        ))}
      </ul>
      <div><Button type="button" onClick={() => setRows((all) => [...all, { key: crypto.randomUUID(), variant: "", qty: "1" }])}>Add another product</Button></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="How often" htmlFor={`every-${at}`}><Select id={`every-${at}`} name="every_days" defaultValue={String(every)}>{[...new Set([...Object.keys(EVERY).map(Number), every])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{everyWords(d)}</option>)}</Select></Field>
        <Field label="Next one" htmlFor={`next-${at}`}><TextInput id={`next-${at}`} type="date" name="next_on" required defaultValue={x?.next_on ?? c.next} /></Field>
        {c.areas.length > 0 && <Field label="How you get it" htmlFor={`zone-${at}`}><Select id={`zone-${at}`} name="zone" value={zone} onChange={(e) => setZone(e.target.value)}>{(c.pickup || !zone) && <option value="">Pick it up</option>}{c.areas.map((z) => <option key={z.id} value={z.id}>{`Delivered: ${z.name}, ${z.fee_cents ? dollars(z.fee_cents) : "free"}`}</option>)}</Select></Field>}
      </div>
      {zone && <Field label="Address to bring it to" htmlFor={`ship-${at}`}><TextArea id={`ship-${at}`} name="ship_to" required maxLength={FIELD.long} autoComplete="street-address" defaultValue={box(x?.ship_to)} /></Field>}
      {c.account && <label className={check}><input type="checkbox" name="account" value="1" defaultChecked={x?.on_account ?? true} className={tick} />Put it on my house account</label>}
      {c.adult && <label className={check}><input type="checkbox" name="auto" value="1" checked={auto} onChange={(e) => setAuto(e.target.checked)} className={tick} />Send it for me when it&apos;s due</label>}
      {auto && <Field label="The most it may cost, in dollars" htmlFor={`most-${at}`} hint="If it costs more that day, we hold it and tell you."><TextInput id={`most-${at}`} name="most" required inputMode="decimal" defaultValue={dollarBox(x?.max_cents)} /></Field>}
      {!c.timer && <p className="text-[15px] text-muted">Orders don&apos;t send themselves yet, and we don&apos;t remind you yet. Until that is switched on, send it from here.</p>}
      {x && <label className={check}><input type="checkbox" name="paused" value="1" defaultChecked={x.paused} className={tick} />Hold this one for now</label>}
    </ActionForm>
  );
}

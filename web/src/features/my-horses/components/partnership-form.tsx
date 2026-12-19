"use client";
import { useActionState, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextArea, TextInput } from "@/components/care/fields";
import type { Partner } from "@/lib/data/rules";
import { savePartnership } from "../actions/racing-actions";
import { SHARE_ROUNDING } from "../domain/text-limits";

type Row = { key: number; name: string; pct: string };

// Edit the racing partnership: name, partners with percent shares (must total 100), managing partner, expense note.
export function PartnershipForm({ horseRef, initial, seed }: {
  horseRef: string;
  initial: { name: string; expense_note: string | null; partners: Partner[] } | null;
  seed: { name: string; share: number }[];
}) {
  const start: Row[] = initial?.partners.length
    ? initial.partners.map((p, i) => ({ key: i, name: p.name, pct: String(p.share_pct) }))
    : seed.length ? seed.map((s, i) => ({ key: i, name: s.name, pct: String(s.share) })) : [{ key: 0, name: "", pct: "" }, { key: 1, name: "", pct: "" }];
  const [rows, setRows] = useState<Row[]>(start);
  const [managing, setManaging] = useState(Math.max(0, initial?.partners.findIndex((p) => p.is_managing) ?? 0));
  const [result, action, pending] = useActionState(savePartnership, null);
  const total = Math.round(rows.reduce((s, r) => s + (Number(r.pct) || 0), 0) * SHARE_ROUNDING) / SHARE_ROUNDING;

  const set = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => {
    setRows((rs) => rs.filter((_, j) => j !== i));
    setManaging((m) => (m === i ? 0 : m > i ? m - 1 : m));
  };

  return (
    <form action={action} className="grid gap-4 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <input type="hidden" name="ref" value={horseRef} />
      <Field label="Partnership name" htmlFor="rp-name">
        <TextInput id="rp-name" name="name" required minLength={2} maxLength={120} defaultValue={initial?.name ?? ""} placeholder="e.g. Fast Friends Racing" />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Partners and shares</legend>
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-[minmax(0,1fr)_6.5rem] items-end gap-2 rounded-[12px] border border-line bg-side p-3 md:grid-cols-[minmax(0,1fr)_7rem_auto_auto]">
            <Field label={`Partner ${i + 1} name`} htmlFor={`rp-p${r.key}`}>
              <TextInput id={`rp-p${r.key}`} name="partner" value={r.name} maxLength={120} onChange={(e) => set(i, { name: e.target.value })} />
            </Field>
            <Field label="Share %" htmlFor={`rp-s${r.key}`}>
              <TextInput id={`rp-s${r.key}`} name="pct" inputMode="decimal" value={r.pct} onChange={(e) => set(i, { pct: e.target.value })} />
            </Field>
            <label className="inline-flex min-h-11 items-center gap-2 text-[15px]">
              <input type="radio" name="managing" value={i} checked={managing === i} onChange={() => setManaging(i)} className="h-5 w-5 accent-[var(--color-teal)]" />
              Managing partner
            </label>
            {rows.length > 1 && <Button variant="ghost" size="sm" icon="trash" onClick={() => remove(i)} aria-label={`Remove partner ${i + 1}`}>Remove</Button>}
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="secondary" size="sm" icon="plus" onClick={() => setRows((rs) => [...rs, { key: Math.max(-1, ...rs.map((x) => x.key)) + 1, name: "", pct: "" }])}>Add partner</Button>
          <p className={total === 100 ? "font-semibold text-ok" : "font-semibold text-error"} aria-live="polite">Total: <span className="num">{total}%</span>{total === 100 ? "" : " (must be 100%)"}</p>
        </div>
      </fieldset>
      <Field label="How expenses are split (optional)" htmlFor="rp-note" hint="For example: training, vet and entry fees split by share; the managing partner pays bills and sends a statement monthly.">
        <TextArea id="rp-note" name="expense_note" maxLength={1000} rows={3} defaultValue={initial?.expense_note ?? ""} />
      </Field>
      <FormNote result={result} />
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Save partnership"}</Button></div>
    </form>
  );
}

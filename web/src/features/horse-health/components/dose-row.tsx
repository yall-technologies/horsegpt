"use client";
import { useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { giveDoseAction } from "../actions/give-dose";
import type { AskFirst } from "../actions/start-medicine";
import { tickDoseAction } from "../actions/tick-dose";
import type { DoseView, PlanView } from "../domain/plan-view";

export type RunAction = (fn: () => Promise<AskFirst>) => void;
const DATE_AND_TIME = "yyyy-mm-ddThh:mm".length, MINUTE_MS = 60_000;
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * MINUTE_MS).toISOString().slice(0, DATE_AND_TIME);

/** One dose: tick it as given with who, when and a note, skip it, or put a skipped one back. */
export function DoseRow({ plan: p, dose: d, busy, run, myName }: { plan: PlanView; dose: DoseView; busy: boolean; run: RunAction; myName: string | null }) {
  const [form, setForm] = useState<{ by: string; at: string; note: string; stock: boolean } | null>(null);
  const [warned, setWarned] = useState<string | null>(null);
  const key = `${p.id}-${d.no}`, what = `dose ${d.no} of ${p.drug}`;
  const tick = (action: "skip" | "reopen") => run(() => tickDoseAction(p.eventId ?? "", d.originalAt, action, p.horseId));
  const give = (sure: boolean) => form && run(async () => {
    const r = await giveDoseAction({ eventId: p.eventId ?? "", originalAt: d.originalAt, planId: p.id, doseNo: d.no, drug: p.drug, dose: p.dose, unit: p.unit, everyHours: p.everyHours, givenBy: form.by,
      givenAt: form.at ? new Date(form.at).toISOString() : new Date().toISOString(), note: form.note, takeFromStock: form.stock && !!p.stockName, horseId: p.horseId, sure });
    if (r?.ask) { setWarned(r.message); return null; }
    if (r?.ok) { setForm(null); setWarned(null); }
    return r;
  });
  return (
    <li className={`grid gap-2 rounded-[12px] border px-3 py-2 ${d.missed ? "border-error bg-error-soft" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="num min-w-0 flex-1 text-[16px]">Dose {d.no}: {d.label}{d.missed && <span className="ml-2 font-semibold text-error">Missed</span>}</span>
        {d.status === "open" ? (
          <>
            <Button variant="primary" size="sm" disabled={busy} aria-label={`Given: ${what}`} aria-expanded={Boolean(form)} onClick={() => { setWarned(null); setForm(form ? null : { by: myName ?? "", at: localNow(), note: "", stock: true }); }}>Given</Button>
            <Button variant="ghost" size="sm" disabled={busy} aria-label={`Skip: ${what}`} onClick={() => tick("skip")}>Skip</Button>
          </>
        ) : (
          <>
            <Badge tone={d.status === "done" ? "ok" : "neutral"}>{d.status === "done" ? "Given" : "Skipped"}</Badge>
            {d.status === "skipped" && <Button variant="ghost" size="sm" disabled={busy} aria-label={`Put back: ${what}`} onClick={() => tick("reopen")}>Put back</Button>}
          </>
        )}
      </div>
      {d.status === "done" && (d.by || d.givenAt || d.note) && <p className="text-[15.5px] text-muted long-text">{[d.by ? `Given by ${d.by}` : null, d.givenAt, d.note].filter(Boolean).join(" · ")}</p>}
      {form && (
        <div className="grid gap-3 rounded-[12px] bg-side p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Who gave it" htmlFor={`${key}-by`}><TextInput id={`${key}-by`} value={form.by} maxLength={60} onChange={(e) => setForm({ ...form, by: e.target.value })} /></Field>
            <Field label="When" htmlFor={`${key}-at`}><TextInput id={`${key}-at`} type="datetime-local" value={form.at} onChange={(e) => { setWarned(null); setForm({ ...form, at: e.target.value }); }} /></Field>
          </div>
          <Field label="Note (optional)" htmlFor={`${key}-note`} hint="Ate it fine, spit some out, swelling at the site"><TextInput id={`${key}-note`} value={form.note} maxLength={500} onChange={(e) => setForm({ ...form, note: e.target.value })} aria-describedby={`${key}-note-hint`} /></Field>
          {p.stockName && <label className="flex min-h-12 items-center gap-2 text-[16px]"><input type="checkbox" className="h-5 w-5" checked={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.checked })} />Take it out of stock ({p.stockName})</label>}
          {warned && <p role="alert" className="rounded-[10px] border border-error-line bg-error-soft p-3 font-semibold">{warned}</p>}
          <div className="flex flex-wrap gap-2">
            {warned ? <Button variant="danger" disabled={busy} onClick={() => give(true)}>Save this dose too</Button> : <Button variant="primary" disabled={busy} onClick={() => give(false)}>{busy ? "Saving..." : "Save as given"}</Button>}
            <Button variant="ghost" onClick={() => { setForm(null); setWarned(null); }}>Cancel</Button>
          </div>
        </div>
      )}
    </li>
  );
}

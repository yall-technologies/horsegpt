"use client";
import { useId, useState } from "react";
import { logVisitAction, billOwnerAction } from "@/app/(app)/vet/actions";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { VISIT_TYPES, type VisitType } from "@/lib/vet";

// Log an exam, a treatment or a medicine on a horse that was shared with me.
export function VisitForm({ horse, horseName, today }: { horse: string; horseName: string; today: string }) {
  const id = useId();
  const [type, setType] = useState<VisitType>("exam");
  const { result, pending, onSubmit } = useSubmit((fd) => logVisitAction(null, fd), () => setType("exam"));
  const t = VISIT_TYPES.find((x) => x.key === type)!;
  const needsProduct = type !== "exam";
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label={`Log a visit for ${horseName}`}>
      <input type="hidden" name="horse" value={horse} />
      <fieldset className="min-w-0">
        <legend className="mb-1 font-semibold">What did you do?</legend>
        <div className="flex flex-wrap gap-2">
          {VISIT_TYPES.map((x) => (
            <label key={x.key} className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] border-line px-4 font-semibold hover:bg-soft has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white">
              <input type="radio" name="type" value={x.key} checked={type === x.key} onChange={() => setType(x.key)} className="sr-only" />{x.label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-[15px] text-muted">{t.about}</p>
      </fieldset>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Short title" htmlFor={`${id}-headline`} hint="Optional, like lameness work-up"><TextInput id={`${id}-headline`} name="headline" maxLength={100} autoComplete="off" aria-describedby={`${id}-headline-hint`} /></Field>
      </div>
      {needsProduct && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === "medicine" ? "Medicine" : "Product used"} htmlFor={`${id}-product`}><TextInput id={`${id}-product`} name="product" maxLength={120} autoComplete="off" /></Field>
          <Field label="Dose" htmlFor={`${id}-dose`}><TextInput id={`${id}-dose`} name="dose" maxLength={120} autoComplete="off" /></Field>
        </div>
      )}
      <Field label={type === "exam" ? "What you found" : "Notes"} htmlFor={`${id}-findings`}><TextArea id={`${id}-findings`} name="findings" rows={4} maxLength={2000} /></Field>
      <Field label="Recheck on" htmlFor={`${id}-recheck`} hint="Optional. Puts a reminder on the calendar."><TextInput id={`${id}-recheck`} name="recheck" type="date" aria-describedby={`${id}-recheck-hint`} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save visit"}</Button></div>
      <Note r={result} />
    </form>
  );
}

export type BillableVisit = { id: string; title: string; dateWords: string };

// Bill the owner for visits I logged: tick them, set a price, send. One line per visit.
export function BillForm({ horse, horseName, visits }: { horse: string; horseName: string; visits: BillableVisit[] }) {
  const id = useId();
  const [picked, setPicked] = useState<string[]>([]);
  const { result, pending, onSubmit } = useSubmit((fd) => billOwnerAction(null, fd), () => setPicked([]));
  const toggle = (v: string) => setPicked((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]));
  // After a send the page reloads its list; keep the "sent" words on screen even though nothing is left to bill.
  if (!visits.length) return <div className="grid gap-3"><p className="text-muted">Every visit you logged on {horseName} is already on a bill, or you haven&apos;t logged one yet.</p><Note r={result} /></div>;
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label={`Bill the owner of ${horseName}`}>
      <input type="hidden" name="horse" value={horse} />
      <fieldset className="min-w-0">
        <legend className="mb-1 font-semibold">Which visits?</legend>
        <ul className="grid gap-2">
          {visits.map((v) => (
            <li key={v.id}>
              <label className="flex min-h-14 cursor-pointer flex-wrap items-center gap-3 rounded-[12px] border border-line px-3 py-2 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                <input type="checkbox" name="visit" value={v.id} checked={picked.includes(v.id)} onChange={() => toggle(v.id)} className="h-6 w-6 accent-[#095751]" />
                <span className="long-text min-w-0 flex-1 font-medium">{v.title || "Vet visit"}<span className="block text-[14.5px] font-normal text-muted">{v.dateWords}</span></span>
                {picked.includes(v.id) && (
                  <span className="flex items-center gap-1"><span aria-hidden="true">$</span>
                    <input name={`amt_${v.id}`} inputMode="decimal" aria-label={`Price for ${v.title || "the visit"}, in dollars`} autoComplete="off" className="input num min-h-11 w-28" /></span>
                )}
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <Field label="Note on the bill" htmlFor={`${id}-notes`} hint="Optional"><TextInput id={`${id}-notes`} name="notes" maxLength={500} autoComplete="off" aria-describedby={`${id}-notes-hint`} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending || picked.length === 0}>{pending ? "Sending..." : "Bill owner"}</Button></div>
      <Note r={result} />
    </form>
  );
}

"use client";
import { useId, useState } from "react";
import { useSubmit } from "@/components/health/use-submit";
import { addExpenseAction, importExpensesAction } from "@/app/(app)/money/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";
import { EXPENSE_KINDS, KIND_LABEL } from "@/lib/expense-csv";

export function ExpenseForm({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState(false);
  const { result, pending, onSubmit } = useSubmit((fd) => addExpenseAction(null, fd), () => { setPicked([]); setCustom(false); });
  const id = useId();
  const toggle = (h: string) => setPicked((p) => (p.includes(h) ? p.filter((x) => x !== h) : [...p, h]));
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Add an expense">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Amount ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" required autoComplete="off" /></Field>
        <Field label="Category" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" defaultValue="vet">{EXPENSE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</Select>
        </Field>
        <Field label="Paid to" htmlFor={`${id}-vendor`} hint="Optional"><TextInput id={`${id}-vendor`} name="vendor" maxLength={120} autoComplete="off" aria-describedby={`${id}-vendor-hint`} /></Field>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-1 font-semibold">Which horses?</legend>
        <p className="mb-2 text-muted">Pick one, or two or more to split the bill. Pick none for a barn-wide bill.</p>
        {horses.length === 0 ? <p className="text-muted">No horses on your list yet. You can still save the expense.</p> : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {horses.map((h) => (
              <li key={h.id}>
                <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
                  <input type="checkbox" name="horse" value={h.id} checked={picked.includes(h.id)} onChange={() => toggle(h.id)} className="h-6 w-6 accent-[#095751]" />
                  <span className="long-text min-w-0 flex-1 font-medium">{h.name}</span>
                  {custom && picked.includes(h.id) && (
                    <span className="flex items-center gap-1"><span aria-hidden="true">$</span>
                      <input name={`amt_${h.id}`} inputMode="decimal" aria-label={`${h.name}'s part in dollars`} autoComplete="off" className="input num min-h-11 w-24" /></span>
                  )}
                </label>
              </li>
            ))}
          </ul>
        )}
        {picked.length > 1 && (
          <div className="mt-3 grid gap-2">
            <label className="flex min-h-12 items-center gap-3"><input type="radio" name="split" value="equal" checked={!custom} onChange={() => setCustom(false)} className="h-5 w-5 accent-[#095751]" />Split equally</label>
            <label className="flex min-h-12 items-center gap-3"><input type="radio" name="split" value="custom" checked={custom} onChange={() => setCustom(true)} className="h-5 w-5 accent-[#095751]" />I&apos;ll set each horse&apos;s part</label>
          </div>
        )}
      </fieldset>
      <Field label="Notes" htmlFor={`${id}-notes`}><TextInput id={`${id}-notes`} name="notes" maxLength={1000} autoComplete="off" /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save expense"}</Button></div>
      <Note r={result} />
    </form>
  );
}

export function ImportForm() {
  const { result, pending, onSubmit } = useSubmit((fd) => importExpensesAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-3" aria-label="Import expenses from a file">
      <Field label="CSV file" htmlFor={`${id}-file`} hint="A spreadsheet saved as CSV with Date and Amount columns. QuickBooks, Xero and our own export all work.">
        <input id={`${id}-file`} name="file" type="file" accept=".csv,text/csv" required aria-describedby={`${id}-file-hint`} className="input min-h-14 py-3" />
      </Field>
      <div><Button type="submit" disabled={pending}>{pending ? "Reading..." : "Import expenses"}</Button></div>
      <Note r={result} />
    </form>
  );
}

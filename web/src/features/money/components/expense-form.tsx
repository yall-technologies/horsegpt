"use client";
import { useId, useRef, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { useSubmit } from "@/components/health/use-submit";
import { Button } from "@core/ui/button";
import { LinkPicker } from "@features/uploads-documents";
import { addExpenseAction } from "../actions/add-expense";
import { sameBillAction } from "../actions/same-bill";
import { FileField } from "./file-field";
import { PaidHowField } from "./paid-how";
import { ReceiptReader, fillBoxes } from "./receipt-reader";
import { SplitPicks } from "./split-picks";
import { uploadFiles } from "./upload-files";

/** What can be filled in ahead, from the address or a read receipt. amount is in dollars, like "120.50". */
export type ExpenseStart = { day?: string; amount?: string; vendor?: string; categoryId?: string };

export function ExpenseForm({ horses, today, categories, barnId, start }: {
  horses: { id: string; name: string }[]; today: string; categories: { id: string; label: string; key: string }[]; barnId: string | null; start?: ExpenseStart;
}) {
  const id = useId();
  const [round, setRound] = useState(0);
  const [same, setSame] = useState(false);
  const anyway = useRef(false);
  const { result, pending, onSubmit } = useSubmit(async (fd) => {
    const go = anyway.current;
    anyway.current = false;
    setSame(false);
    if (!go) {
      const check = await sameBillAction(fd);
      if (check && !check.ok) { setSame(true); return check; }
    }
    return (await uploadFiles(fd)) ?? addExpenseAction(fd);
  }, () => setRound((n) => n + 1));
  const first = start?.categoryId ?? categories.find((c) => c.key === "vet")?.id;
  return (
    <form onSubmit={onSubmit} onChange={() => setSame(false)} className="grid gap-4" aria-label="Add money out">
      <div key={round} className="grid gap-4">
        <input type="hidden" name="barn" value={barnId ?? ""} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={start?.day ?? today} max={today} required /></Field>
          <Field label="Amount ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" defaultValue={start?.amount} required autoComplete="off" /></Field>
          <Field label="Category" htmlFor={`${id}-cat`}><Select id={`${id}-cat`} name="category" defaultValue={first}>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Paid to" htmlFor={`${id}-vendor`} hint="Optional"><TextInput id={`${id}-vendor`} name="vendor" defaultValue={start?.vendor} maxLength={120} autoComplete="off" aria-describedby={`${id}-vendor-hint`} /></Field>
          <PaidHowField />
          <Field label="Business part (%)" htmlFor={`${id}-biz`} hint="How much of this is for the business."><TextInput id={`${id}-biz`} name="business" type="number" min={0} max={100} defaultValue={100} inputMode="numeric" aria-describedby={`${id}-biz-hint`} /></Field>
        </div>
        <SplitPicks horses={horses} />
        <LinkPicker label="Also link to a farm, business or animal" hint="Optional. Type a farm, barn, business or other animal. You can pick more than one." />
        <FileField />
        <ReceiptReader onRead={fillBoxes} />
        <Field label="Notes" htmlFor={`${id}-notes`}><TextInput id={`${id}-notes`} name="notes" maxLength={1000} autoComplete="off" /></Field>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save expense"}</Button>
        {same && <Button type="submit" variant="secondary" disabled={pending} onClick={() => { anyway.current = true; }}>Save it anyway</Button>}
      </div>
      <Note r={result} />
    </form>
  );
}

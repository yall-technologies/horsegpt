"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { saveExpenseLineAction } from "../actions/save-expense-line";
import type { HorseChoice } from "../domain/book";
import { boxAmount } from "../domain/form";
import { BUSINESS_PCT } from "../config/books-limits";
import { WORDS } from "../config/money-limits";
import { FileField } from "./file-field";
import { PaidHowField } from "./paid-how";
import { SaveForm } from "./save-form";
import { SplitPicks } from "./split-picks";
import { uploadFiles } from "./upload-files";

type Start = { id: string; day: string; cents: number; categoryId: string; who: string; notes: string; businessPct: number; paidHow: string; parts: { animalId: string; cents: number }[] };

export function ExpenseLineForm({ line, horses, categories, today }: { line: Start; horses: HorseChoice[]; categories: { id: string; label: string }[]; today: string }) {
  const id = useId();
  return (
    <SaveForm name="Change this expense" label="Save changes" action={async (fd) => (await uploadFiles(fd)) ?? saveExpenseLineAction(fd)}>
      <input type="hidden" name="id" value={line.id} />
      {/* The boxes start over from what was saved, so a save never shows the old values again. */}
      <div key={JSON.stringify(line)} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={line.day} max={today} required /></Field>
          <Field label="Amount ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" defaultValue={boxAmount(line.cents)} required autoComplete="off" /></Field>
          <Field label="Category" htmlFor={`${id}-cat`}><Select id={`${id}-cat`} name="category" defaultValue={line.categoryId}>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Paid to" htmlFor={`${id}-vendor`}><TextInput id={`${id}-vendor`} name="vendor" defaultValue={line.who} maxLength={WORDS.name} autoComplete="off" /></Field>
          <PaidHowField value={line.paidHow} />
          <Field label="Business part (%)" htmlFor={`${id}-biz`} hint="How much of this is for the business."><TextInput id={`${id}-biz`} name="business" type="number" min={0} max={BUSINESS_PCT} defaultValue={line.businessPct} inputMode="numeric" aria-describedby={`${id}-biz-hint`} /></Field>
        </div>
        <SplitPicks horses={horses} parts={line.parts} />
        <FileField />
        <Field label="Notes" htmlFor={`${id}-notes`}><TextInput id={`${id}-notes`} name="notes" defaultValue={line.notes} maxLength={WORDS.notes} autoComplete="off" /></Field>
      </div>
    </SaveForm>
  );
}

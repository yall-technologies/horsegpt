"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { saveIncomeLineAction } from "../actions/save-income-line";
import type { HorseChoice } from "../domain/book";
import { boxAmount } from "../domain/form";
import { WORDS } from "../config/money-limits";
import { FileField } from "./file-field";
import { PaidHowField } from "./paid-how";
import { SaveForm } from "./save-form";
import { uploadFiles } from "./upload-files";

type Start = { id: string; day: string; cents: number; categoryId: string; who: string; notes: string; paidHow: string; parts: { animalId: string }[] };

export function IncomeLineForm({ line, horses, categories, today }: { line: Start; horses: HorseChoice[]; categories: { id: string; label: string }[]; today: string }) {
  const id = useId();
  return (
    <SaveForm name="Change this money in" label="Save changes" action={async (fd) => (await uploadFiles(fd)) ?? saveIncomeLineAction(fd)}>
      <input type="hidden" name="id" value={line.id} />
      {/* The boxes start over from what was saved, so a save never shows the old values again. */}
      <div key={JSON.stringify(line)} className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={line.day} max={today} required /></Field>
          <Field label="Amount ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" defaultValue={boxAmount(line.cents)} required autoComplete="off" /></Field>
          <Field label="Category" htmlFor={`${id}-cat`}><Select id={`${id}-cat`} name="category" defaultValue={line.categoryId}>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Paid by" htmlFor={`${id}-payer`}><TextInput id={`${id}-payer`} name="payer" defaultValue={line.who} maxLength={WORDS.name} autoComplete="off" /></Field>
          <PaidHowField value={line.paidHow} />
          {horses.length > 0 && (
            <Field label="Horse" htmlFor={`${id}-horse`}><Select id={`${id}-horse`} name="horse" defaultValue={line.parts[0]?.animalId ?? ""}><option value="">No one horse</option><HorseOptions horses={horses} /></Select></Field>
          )}
        </div>
        <FileField />
        <Field label="Notes" htmlFor={`${id}-notes`}><TextInput id={`${id}-notes`} name="notes" defaultValue={line.notes} maxLength={WORDS.notes} autoComplete="off" /></Field>
      </div>
    </SaveForm>
  );
}

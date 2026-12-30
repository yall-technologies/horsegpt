"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { addIncomeAction } from "../actions/add-income";
import type { HorseChoice } from "../domain/book";
import { WORDS } from "../config/money-limits";
import { FileField } from "./file-field";
import { PaidHowField } from "./paid-how";
import { SaveForm } from "./save-form";
import { uploadFiles } from "./upload-files";

export function IncomeForm({ horses, today, categories, barnId }: { horses: HorseChoice[]; today: string; categories: { id: string; label: string }[]; barnId: string | null }) {
  const id = useId();
  const [round, setRound] = useState(0);
  const save = async (fd: FormData) => {
    const problem = await uploadFiles(fd);
    if (problem) return problem;
    const r = await addIncomeAction(fd);
    if (r?.ok) setRound((n) => n + 1);
    return r;
  };
  return (
    <SaveForm key="income" action={save} label="Save money in" name="Add money in">
      <div key={round} className="grid gap-4">
        <input type="hidden" name="barn" value={barnId ?? ""} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" htmlFor={`${id}-date`}><TextInput id={`${id}-date`} name="date" type="date" defaultValue={today} max={today} required /></Field>
          <Field label="Amount ($)" htmlFor={`${id}-amount`}><TextInput id={`${id}-amount`} name="amount" inputMode="decimal" required autoComplete="off" /></Field>
          <Field label="Category" htmlFor={`${id}-cat`}><Select id={`${id}-cat`} name="category">{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field>
          <Field label="Paid by" htmlFor={`${id}-payer`} hint="Optional"><TextInput id={`${id}-payer`} name="payer" maxLength={WORDS.name} autoComplete="off" aria-describedby={`${id}-payer-hint`} /></Field>
          <PaidHowField />
          {horses.length > 0 && (
            <Field label="Horse" htmlFor={`${id}-horse`} hint="Optional"><Select id={`${id}-horse`} name="horse" aria-describedby={`${id}-horse-hint`}><option value="">No one horse</option><HorseOptions horses={horses} /></Select></Field>
          )}
        </div>
        <FileField />
        <Field label="Notes" htmlFor={`${id}-notes`}><TextInput id={`${id}-notes`} name="notes" maxLength={WORDS.notes} autoComplete="off" /></Field>
      </div>
    </SaveForm>
  );
}

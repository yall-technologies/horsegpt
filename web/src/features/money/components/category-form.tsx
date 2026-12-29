"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { saveCategoryAction } from "../actions/save-category";
import type { Category, TaxLine } from "../domain/categories";
import { WORDS } from "../config/money-limits";
import { SaveForm } from "./save-form";

/** Adds a category, or changes the name and tax line of one. */
export function CategoryForm({ category, barnId, lines }: { category?: Category; barnId: string | null; lines: { income: TaxLine[]; expense: TaxLine[] } }) {
  const id = useId();
  const [kind, setKind] = useState<"income" | "expense">(category?.kind ?? "expense");
  return (
    <SaveForm action={saveCategoryAction} label={category ? "Save category" : "Add category"} name={category ? `Change ${category.label}` : "Add a category"}>
      {category ? <><input type="hidden" name="id" value={category.id} /><input type="hidden" name="kind" value={category.kind} /></> : (
        <>
          <input type="hidden" name="barn" value={barnId ?? ""} />
          <Field label="Money out or in" htmlFor={`${id}-kind`}>
            <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value === "income" ? "income" : "expense")}><option value="expense">Money out</option><option value="income">Money in</option></Select>
          </Field>
        </>
      )}
      <div key={`${category?.label}|${category?.taxLine}`} className="grid gap-4">
        <Field label="Name" htmlFor={`${id}-label`}><TextInput id={`${id}-label`} name="label" defaultValue={category?.label} maxLength={WORDS.short} required autoComplete="off" /></Field>
        <Field label="Tax line (Schedule F)" htmlFor={`${id}-line`} hint="Optional">
          <Select key={kind} id={`${id}-line`} name="tax_line" defaultValue={category?.taxLine ?? ""} aria-describedby={`${id}-line-hint`}>
            <option value="">Other</option>
            {lines[kind].map((l) => <option key={l.line} value={l.line}>{l.line} {l.name}</option>)}
          </Select>
        </Field>
      </div>
    </SaveForm>
  );
}

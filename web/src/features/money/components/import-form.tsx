"use client";
import { useId } from "react";
import { Field } from "@/components/care/fields";
import { importExpensesAction } from "../actions/import-expenses";
import { SaveForm } from "./save-form";

export function ImportForm({ book }: { book: string }) {
  const id = useId();
  return (
    <SaveForm action={importExpensesAction} label="Import expenses" busy="Reading..." variant="secondary" name="Import expenses from a file">
      <input type="hidden" name="book" value={book} />
      <Field label="CSV file" htmlFor={id} hint="A spreadsheet saved as CSV with Date and Amount columns. QuickBooks, Xero and our own download all work. Every amount is added as money out.">
        <input id={id} name="file" type="file" accept=".csv,text/csv" required aria-describedby={`${id}-hint`} className="input min-h-14 py-3" />
      </Field>
    </SaveForm>
  );
}

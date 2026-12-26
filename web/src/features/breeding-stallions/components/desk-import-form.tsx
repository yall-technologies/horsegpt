"use client";
import { useActionState } from "react";
import { ActionForm } from "@/components/breeding/action-form";
import { Field, FormNote, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { importReport } from "../actions/import-report";
import { DeskImportList } from "./desk-import-list";

/** Two steps: look at what was read, then save the new mares. */
export function DeskImportForm({ stallion, year }: { stallion: string; year: number }) {
  const [state, run, pending] = useActionState(importReport, null);
  return (
    <div className="grid gap-4">
      <form action={run} className="grid gap-4">
        <input type="hidden" name="stallion" value={stallion} />
        <input type="hidden" name="season" value={year} />
        <input type="hidden" name="step" value="preview" />
        <Field label="CSV file" htmlFor="im-file"><TextInput id="im-file" name="file" type="file" accept=".csv,text/csv" /></Field>
        <Field label="Or paste the lines, headings first" htmlFor="im-text" hint="Headings such as Mare, Registration number, First date, Last date, Method, Result.">
          <TextArea id="im-text" name="text" aria-describedby="im-text-hint" />
        </Field>
        <div><Button type="submit" disabled={pending}>{pending ? "Reading…" : "Show what it says"}</Button></div>
      </form>
      {state && !state.ok && <FormNote result={state} />}
      {state?.ok && <p role="status">{state.message}</p>}
      {state?.rows && <DeskImportList rows={state.rows} />}
      {state?.text && <ActionForm key={state.text} action={importReport} submit="Save the new mares" hidden={{ stallion, season: String(year), step: "save", text: state.text }} />}
    </div>
  );
}

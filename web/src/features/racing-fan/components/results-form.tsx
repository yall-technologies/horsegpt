"use client";
import { useId } from "react";
import { Button } from "@core/ui/button";
import { FormNote, TextInput } from "@/components/care/fields";
import { saveResults } from "../actions/save-results";
import { useKeptForm } from "./use-kept-form";

const PLACE_LENGTH = 2;

/** Where each horse finished, typed by the member who runs the race. */
export function ResultsForm({ cardId, horses }: { cardId: string; horses: { id: string; label: string; finish: number | null }[] }) {
  const { result, pending, formProps } = useKeptForm(saveResults);
  const id = useId();
  return (
    <form {...formProps} className="grid gap-3">
      <input type="hidden" name="card" value={cardId} />
      <p className="text-[15px] text-muted">Type where each horse finished (1 = winner). Leave the rest empty. Two horses may share a place.</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {horses.map((e) => (
          <li key={e.id} className="flex items-center gap-3">
            <TextInput key={e.finish ?? ""} id={`${id}-${e.id}`} name={`pos-${e.id}`} inputMode="numeric" maxLength={PLACE_LENGTH} defaultValue={e.finish ?? ""} className="w-20 shrink-0 text-center" aria-label={`Finish for ${e.label}`} />
            <label htmlFor={`${id}-${e.id}`} className="min-w-0 long-text">{e.label}</label>
          </li>
        ))}
      </ul>
      <div><Button type="submit" variant="primary" icon="ribbon" disabled={pending}>{pending ? "Saving..." : "Save results"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

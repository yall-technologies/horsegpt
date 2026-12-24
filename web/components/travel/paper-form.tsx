"use client";
import { useId } from "react";
import { addPaperAction, type FormResult } from "@/app/(app)/travel/actions";
import { Select, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "./ui";

// Add a Coggins or health certificate date for one horse, right from the trip's papers check.
export function PaperForm({ tripId, horseId, horseName }: { tripId: string; horseId: string; horseName: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addPaperAction, null);
  const id = useId();
  return (
    <details className="rounded-[12px] border border-line px-3 py-1">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Add a Coggins or health certificate date</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 py-2">
        <input type="hidden" name="trip" value={tripId} />
        <input type="hidden" name="horse" value={horseId} />
        <div className="field">
          <label htmlFor={`${id}-k`}>Paper for {horseName}</label>
          <Select id={`${id}-k`} name="kind" defaultValue="coggins">
            <option value="coggins">Coggins test</option>
            <option value="health_certificate">Health certificate (CVI)</option>
          </Select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-d`}>Date done</label>
          <TextInput id={`${id}-d`} name="date" type="date" required />
        </div>
        <div className="field">
          <label htmlFor={`${id}-r`}>Coggins result (skip for a health certificate)</label>
          <Select id={`${id}-r`} name="result" defaultValue="">
            <option value="">Pick the result</option>
            <option value="negative">Negative</option>
            <option value="positive">Positive</option>
            <option value="pending">Pending</option>
          </Select>
        </div>
        <Note result={s} />
        <Submit pending={pending} busy="Saving…" variant="secondary" icon="check" className="justify-self-start">Save date</Submit>
      </form>
    </details>
  );
}

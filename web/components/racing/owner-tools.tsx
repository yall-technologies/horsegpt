"use client";
import { useActionState, useId } from "react";
import { addEntryAction, resultsAction, type FormResult } from "@/app/(app)/race-picks/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, TextInput } from "@/components/care/fields";

const safe = (fn: (p: FormResult, f: FormData) => Promise<FormResult>) => async (p: FormResult, f: FormData) => {
  try { return await fn(p, f); } catch { return { ok: false, message: "No signal, or the server didn't answer. Try again." } as FormResult; }
};

export function AddEntryForm({ cardId }: { cardId: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(safe(addEntryAction), null);
  const id = useId();
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="card" value={cardId} />
      <div className="grid grid-cols-[6rem_1fr] gap-3 md:grid-cols-[6rem_2fr_1fr_1fr_6rem]">
        <Field label="Program" htmlFor={`${id}-no`}><TextInput id={`${id}-no`} name="programNo" required maxLength={3} autoComplete="off" /></Field>
        <Field label="Horse" htmlFor={`${id}-h`}><TextInput id={`${id}-h`} name="horse" required maxLength={120} autoComplete="off" /></Field>
        <Field label="Jockey" htmlFor={`${id}-j`}><TextInput id={`${id}-j`} name="jockey" maxLength={80} autoComplete="off" /></Field>
        <Field label="Trainer" htmlFor={`${id}-t`}><TextInput id={`${id}-t`} name="trainer" maxLength={80} autoComplete="off" /></Field>
        <Field label="ML" htmlFor={`${id}-ml`}><TextInput id={`${id}-ml`} name="ml" maxLength={10} placeholder="5-2" autoComplete="off" /></Field>
      </div>
      <div><Button type="submit" icon="plus" disabled={pending}>{pending ? "Adding…" : "Add horse"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

export function ResultsForm({ cardId, entries }: { cardId: string; entries: { id: string; label: string; finish: number | null; scratched: boolean }[] }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(safe(resultsAction), null);
  const id = useId();
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="card" value={cardId} />
      <p className="text-[15px] text-muted">Type where each horse finished (1 = winner). Leave the rest empty.</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {entries.filter((e) => !e.scratched).map((e) => (
          <li key={e.id} className="flex items-center gap-3">
            <TextInput id={`${id}-${e.id}`} name={`pos-${e.id}`} inputMode="numeric" maxLength={2} defaultValue={e.finish ?? ""} className="w-20 text-center" aria-label={`Finish for ${e.label}`} />
            <label htmlFor={`${id}-${e.id}`} className="long-text">{e.label}</label>
          </li>
        ))}
      </ul>
      <div><Button type="submit" variant="primary" icon="ribbon" disabled={pending}>{pending ? "Saving…" : "Save results"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

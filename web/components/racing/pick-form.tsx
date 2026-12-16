"use client";
import { useActionState, useId } from "react";
import { savePickAction, type FormResult } from "@/app/(app)/race-picks/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";

type Opt = { id: string; label: string };
type Mine = { win_entry: string | null; place_entry: string | null; show_entry: string | null; exacta_first: string | null; exacta_second: string | null; note: string | null } | null;

// Your pick for one race: win, place, show and an exacta, with a short note. Saving again changes it.
export function PickForm({ cardId, options, mine }: { cardId: string; options: Opt[]; mine: Mine }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    try { return await savePickAction(prev, fd); } catch { return { ok: false, message: "No signal, or the server didn't answer. Try again." }; }
  }, null);
  const id = useId();
  const sel = (name: string, label: string, value: string | null | undefined, hint?: string) => (
    // Keyed on the saved value: React clears a form after a save, and without this the fields would clear to the old pick.
    <Field key={`${name}:${value ?? ""}`} label={label} htmlFor={`${id}-${name}`} hint={hint}>
      <Select id={`${id}-${name}`} name={name} defaultValue={value ?? ""} aria-describedby={hint ? `${id}-${name}-hint` : undefined}>
        <option value="">No pick</option>
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </Select>
    </Field>
  );
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="card" value={cardId} />
      <div className="grid gap-4 md:grid-cols-3">
        {sel("win", "Win", mine?.win_entry, "Finishes first")}
        {sel("place", "Place", mine?.place_entry, "First or second")}
        {sel("show", "Show", mine?.show_entry, "Top three")}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {sel("ex1", "Exacta: first", mine?.exacta_first)}
        {sel("ex2", "Exacta: second", mine?.exacta_second)}
      </div>
      <Field label="Why (optional)" htmlFor={`${id}-note`} hint="A short note others can read. 280 letters.">
        <TextInput key={mine?.note ?? ""} id={`${id}-note`} name="note" maxLength={280} defaultValue={mine?.note ?? ""} aria-describedby={`${id}-note-hint`} autoComplete="off" />
      </Field>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : mine ? "Update my pick" : "Save my pick"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

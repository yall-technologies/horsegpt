"use client";
import { startTransition, useActionState, useId, useState } from "react";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { useHydrated } from "@core/ui/use-hydrated";
import { saveListEntryAction } from "../../actions/list-entry-save";
import type { FormResult } from "../../data/action-shared";
import { LABEL_CHARS } from "../../domain/list-check";
import type { RideList } from "../../domain/ride-lists";
import { DetailFields } from "./detail-fields";

export type EntryView = { key: string; label: string; detail: Record<string, unknown>; position: number; active: boolean };

/** One entry's form. entry null: a new one at the end of the list. A save that is refused keeps what was typed. */
export function EntryForm({ list, entry, next }: { list: RideList; entry: EntryView | null; next: number }) {
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    const r = await saveListEntryAction(prev, fd).catch(() => ({ ok: false, message: "No signal. Nothing was saved: try again." }));
    if (r?.ok && !entry) setRound((n) => n + 1); // an empty form for the next one; a changed entry keeps what was typed
    return r;
  }, null);
  const id = useId();
  const ready = useHydrated(); // before that a tap would reload the page with the form in the address
  return (
    <div className="grid gap-3">
      {/* onSubmit instead of action: React would otherwise clear the fields after a refusal. */}
      <form key={round} onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="grid gap-4">
        <input type="hidden" name="list" value={list} />
        <input type="hidden" name="key" value={entry?.key ?? ""} />
        <Field label="Name" htmlFor={`${id}-label`}><TextInput id={`${id}-label`} name="label" required maxLength={LABEL_CHARS} defaultValue={entry?.label ?? ""} autoComplete="off" /></Field>
        <Field label="Position" htmlFor={`${id}-pos`} hint="Lower numbers come first."><TextInput id={`${id}-pos`} name="position" inputMode="numeric" required defaultValue={entry?.position ?? next} /></Field>
        <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="active" defaultChecked={entry?.active ?? true} className="h-5 w-5" />On (members can see it)</label>
        <DetailFields list={list} detail={entry?.detail ?? {}} id={id} />
        <div><Button type="submit" variant="primary" icon="check" disabled={pending || !ready}>{entry ? "Save changes" : "Add an entry"}</Button></div>
      </form>
      <FormNote result={result} />
    </div>
  );
}

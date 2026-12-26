"use client";
import { useActionState } from "react";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Note } from "@/components/travel/ui";
import type { FormResult } from "../domain/form";

/** A two-tap remove button that says why if it couldn't. */
export function TripRemove({ action, fields, label, confirmLabel }: {
  action: (s: FormResult, f: FormData) => Promise<FormResult>; fields: Record<string, string>; label: string; confirmLabel: string;
}) {
  const [state, run] = useActionState<FormResult, FormData>(action, null);
  return (
    <form action={run} className="grid gap-2">
      {Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <ConfirmButton label={label} confirmLabel={confirmLabel} className="btn btn-danger min-h-11 justify-self-start" />
      {state && !state.ok && <Note result={state} />}
    </form>
  );
}

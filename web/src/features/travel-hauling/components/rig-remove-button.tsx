"use client";
import { useActionState } from "react";
import { Note } from "@/components/travel/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import type { FormResult } from "../domain/form";

// A second-tap delete for one saved line, with the plain reason when it can't be deleted.
export function RemoveButton({ action, id, label, confirmLabel }: {
  action: (s: FormResult, f: FormData) => Promise<FormResult>; id: string; label: string; confirmLabel: string;
}) {
  const [result, run] = useActionState<FormResult, FormData>(action, null);
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="id" value={id} />
      <ConfirmButton label={label} confirmLabel={confirmLabel} className="btn btn-danger min-h-11" />
      {result && !result.ok && <Note result={result} />}
    </form>
  );
}

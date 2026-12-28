"use client";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Button } from "@core/ui/button";
import { FormNote } from "@/components/care/fields";
import type { FormResult } from "../../data/action-shared";
import { useRideAction } from "./use-ride-action";

/** A form that is one button: the id goes with it. confirm: asks for a second tap first. */
export function OneButton({ action, id, label, confirm, about }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; id: string; label: string; confirm?: string; about?: string;
}) {
  const [result, run, pending] = useRideAction(action);
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="id" value={id} />
      {confirm
        ? <ConfirmButton label={label} confirmLabel={confirm} className="btn btn-danger min-h-12" />
        : <Button type="submit" variant="secondary" disabled={pending}>{label}{about && <span className="sr-only">: {about}</span>}</Button>}
      <FormNote result={result} />
    </form>
  );
}

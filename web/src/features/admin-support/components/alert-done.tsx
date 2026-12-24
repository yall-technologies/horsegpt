"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { alertDoneAction } from "../services/alert-done-action";

/** The Done button on one problem. */
export function AlertDone({ id, what }: { id: string; what: string }) {
  const [state, act, busy] = useActionState(alertDoneAction, {});
  return (
    <form action={act} className="grid justify-items-start gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={busy} aria-label={`Mark done: ${what}`}>{busy ? "Saving" : "Mark done"}</Button>
      {state.error && <p role="alert" className="text-[14px] text-error">{state.error}</p>}
    </form>
  );
}

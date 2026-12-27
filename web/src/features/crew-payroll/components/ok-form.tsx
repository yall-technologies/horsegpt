"use client";
import { startTransition, useActionState, type FormEvent } from "react";
import { Button } from "@core/ui/button";
import { okHours } from "../actions/ok-hours";

export const OK_FORM = "ok-hours";
/** Says yes to every ticked stretch on the page. The tick boxes sit beside each stretch and name this form. */
export function OkForm() {
  const [result, run, pending] = useActionState(okHours, null);
  // Posted by hand, so what was ticked stays ticked when something is wrong.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); startTransition(() => run(f)); };
  return (
    <form id={OK_FORM} action={run} onSubmit={onSubmit} className="grid justify-items-start gap-2">
      <Button type="submit" variant="primary" disabled={pending}>{pending ? "Working…" : "Say yes to the ticked hours"}</Button>
      {result && <p role={result.ok ? "status" : "alert"} className="font-semibold">{result.message}</p>}
    </form>
  );
}

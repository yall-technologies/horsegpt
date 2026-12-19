"use client";
import { useActionState } from "react";
import type { FormState } from "../domain/form-state";
import { makeRecapAction } from "../actions/make-recap-action";

// "Make the recap" once the call is over (everyone agreed during the call).
export function MakeRecapForm({ callId }: { callId: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(makeRecapAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="call" value={callId} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary min-h-12 justify-self-start">{pending ? "Writing the recap…" : "Make the recap"}</button>
    </form>
  );
}

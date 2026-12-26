"use client";
import { useActionState, type ReactNode } from "react";
import type { CareState } from "../domain/account-care";

type Act = (s: CareState, f: FormData) => Promise<CareState>;

/** A small form that says how it went under itself. `fields` are sent along unseen. */
export function CareForm({ action, fields = {}, children, className = "grid gap-3" }: { action: Act; fields?: Record<string, string>; children: ReactNode; className?: string }) {
  const [state, send, busy] = useActionState<CareState, FormData>(action, {});
  return (
    <form action={send} className={className}>
      {Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <fieldset disabled={busy} className="contents">{children}</fieldset>
      {state.error && <p role="alert" className="error-box">{state.error}</p>}
      {state.done && <p role="status" className="font-semibold text-ok">{state.done}</p>}
    </form>
  );
}

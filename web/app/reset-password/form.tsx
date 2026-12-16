"use client";
import { useActionState } from "react";
import { setNewPassword, type ResetState } from "./actions";

export function ResetForm() {
  const [s, action, pending] = useActionState<ResetState, FormData>(setNewPassword, {});
  return (
    <form action={action} className="grid gap-4" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="password">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} required className="input" aria-describedby="pw-hint" />
        <span className="hint" id="pw-hint">At least 10 characters.</span>
      </div>
      <div className="field">
        <label htmlFor="again">Type it again</label>
        <input id="again" name="again" type="password" autoComplete="new-password" required className="input" />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { requestReset, type ForgotState } from "./actions";

export function ForgotForm() {
  const [s, action, pending] = useActionState<ForgotState, FormData>(requestReset, {});
  if (s.sent)
    return (
      <p role="status" className="long-text">
        If {s.email} has a HorseGPT account, a reset link is on its way. It works once and expires in 1 hour. Check your spam folder if you don&rsquo;t see it in a few minutes.
      </p>
    );
  return (
    <form action={action} className="grid gap-4" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="email">Email on your account</label>
        <input id="email" name="email" type="email" autoComplete="email" required className="input" defaultValue={s.email} />
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Sending…" : "Email me a reset link"}</button>
    </form>
  );
}

"use client";
import { useActionState } from "react";
import { join, type JoinState } from "./actions";
import { US_STATES } from "@/lib/states";

export function JoinForm({ code }: { code: string }) {
  const [s, action, pending] = useActionState<JoinState, FormData>(join, {});
  const bad = (f: string) => s.field === f || undefined;
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="code" value={code} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="first_name">First name</label>
          <input id="first_name" name="first_name" autoComplete="given-name" className="input" required maxLength={60}
            defaultValue={s.fields?.first_name} aria-invalid={bad("first_name")} />
        </div>
        <div className="field">
          <label htmlFor="last_name">Last name</label>
          <input id="last_name" name="last_name" autoComplete="family-name" className="input" required maxLength={60}
            defaultValue={s.fields?.last_name} aria-invalid={bad("last_name")} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="email">Email</label>
        <span className="hint" id="email-hint">Use the email address this invite was sent to.</span>
        <input id="email" name="email" type="email" autoComplete="email" className="input" required
          aria-describedby="email-hint" defaultValue={s.fields?.email} aria-invalid={bad("email")} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <span className="hint" id="pw-hint">At least 10 characters.</span>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} className="input" required
          aria-describedby="pw-hint" aria-invalid={bad("password")} />
      </div>
      <div className="field">
        <label htmlFor="state">State you live in</label>
        <select id="state" name="state" className="input" defaultValue={s.fields?.state ?? ""} aria-invalid={bad("state")}>
          <option value="">Outside the US, or prefer not to say</option>
          {US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
        </select>
      </div>
      <label className="flex items-start gap-3 min-h-11">
        <input type="checkbox" name="is_18_plus" value="yes" className="mt-1 h-6 w-6 accent-teal" required aria-invalid={bad("is_18_plus")} />
        <span>I am 18 or older.</span>
      </label>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Making your account…" : "Make my account"}</button>
    </form>
  );
}

"use client";
import { useActionState, useState } from "react";
import { join, type JoinState } from "./actions";
import { Button, Icon } from "@/components/ui";

// Invite sign-up. No age question: riders under 18 use HorseGPT. The invite only works for the email it was sent to.
export function JoinForm({ code, lockedEmail }: { code: string; lockedEmail: string | null }) {
  const [s, action, pending] = useActionState<JoinState, FormData>(join, {});
  const [show, setShow] = useState(false);
  const bad = (f: string) => s.field === f || undefined;
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  return (
    <form action={action} className="grid gap-5" noValidate>
      <input type="hidden" name="code" value={code} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="email">Email</label>
        <div className="relative">
          <Icon name="lock" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          {lockedEmail ? (
            <input id="email" name="email" type="email" readOnly value={lockedEmail} aria-describedby="email-hint"
              className={`${big} bg-soft pl-12`} />
          ) : (
            <input id="email" name="email" type="email" autoComplete="email" required aria-describedby="email-hint"
              defaultValue={s.fields?.email} aria-invalid={bad("email")} className={`${big} pl-12`} />
          )}
        </div>
        <span className="hint" id="email-hint">{lockedEmail ? "This invite only works for this email." : "Use the email this invite was sent to. It only works for that email."}</span>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="field">
          <label htmlFor="first_name">First name</label>
          <input id="first_name" name="first_name" autoComplete="given-name" className={big} required maxLength={60}
            defaultValue={s.fields?.first_name} aria-invalid={bad("first_name")} />
        </div>
        <div className="field">
          <label htmlFor="last_name">Last name</label>
          <input id="last_name" name="last_name" autoComplete="family-name" className={big} required maxLength={60}
            defaultValue={s.fields?.last_name} aria-invalid={bad("last_name")} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="password">Create password</label>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} autoComplete="new-password" minLength={10} required
            aria-describedby="pw-hint" aria-invalid={bad("password")} className={`${big} pr-14`} />
          <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1/2 grid h-12 w-12 -translate-y-1/2 place-items-center rounded-[10px] text-muted hover:bg-soft">
            <Icon name={show ? "eyeOff" : "eye"} size={22} />
          </button>
        </div>
        <span className="hint" id="pw-hint">At least 10 characters.</span>
      </div>
      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Making your account…" : "Create account"}
      </Button>
    </form>
  );
}

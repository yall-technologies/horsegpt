"use client";
import { useActionState, useRef, useState } from "react";
import { join, type JoinState } from "../actions/join";
import { prepareOAuth } from "../actions/prepare-oauth";
import { OAuthButtons } from "./oauth-buttons";
import type { OAuthProvider } from "../domain/providers";
import Link from "next/link";
import { Button, Icon } from "@core/ui";
import { trackAttrs } from "@features/admin-support";
import { AGE_GROUPS } from "@features/trust-safety";

// Invite sign-up. Riders under 18 use HorseGPT; the age group only decides whether a parent sets the account up (under 13).
// The invite only works for the email it was sent to; when it is locked to one, the page shows a masked hint of it (first letter and domain).
export function JoinForm({ code, emailHint, providers = [] }: { code: string; emailHint: string | null; providers?: OAuthProvider[] }) {
  const [s, action, pending] = useActionState<JoinState, FormData>(join, {});
  const formRef = useRef<HTMLFormElement>(null);
  const [oauthUnder13, setOauthUnder13] = useState(false);
  const [show, setShow] = useState(false);
  const bad = (f: string) => s.field === f || undefined;
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  if (s.under13 || oauthUnder13) return (
    <div className="grid gap-4" role="status">
      <h2>A parent or guardian sets this up</h2>
      <p>Riders under 13 are welcome on HorseGPT. The law asks us to get a parent&rsquo;s permission first, so a parent or guardian makes the account and manages it for you. We didn&rsquo;t save anything you typed.</p>
      <p>Show this to your parent or guardian and ask them to open <Link className="tap-link" href="/legal/parent-accounts">Accounts for riders under 13</Link>.</p>
    </div>
  );
  return (
    <form ref={formRef} action={action} className="grid gap-5" noValidate {...trackAttrs("signup_started", { surface: "email" })}>
      <input type="hidden" name="code" value={code} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="email">Email</label>
        <div className="relative">
          <Icon name="lock" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
          <input id="email" name="email" type="email" autoComplete="email" required aria-describedby="email-hint"
            defaultValue={s.fields?.email} aria-invalid={bad("email")} className={`${big} pl-12`} />
        </div>
        <span className="hint" id="email-hint">{emailHint ? `This invite was sent to ${emailHint}. Use that email: it only works for that email.` : "Use the email this invite was sent to. It only works for that email."}</span>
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
      <fieldset className="field">
        <legend id="age-legend" tabIndex={-1} className="font-semibold">How old are you?</legend>
        <div className="flex flex-wrap gap-x-6">
          {AGE_GROUPS.map(([k, l]) => (
            <label key={k} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="age_group" value={k} defaultChecked={s.fields?.age_group === k} />{l}
            </label>
          ))}
        </div>
        <span className="hint">Riders of every age are welcome. Under 13, a parent sets up the account.</span>
      </fieldset>
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" className={big} required minLength={3} maxLength={24} pattern="[a-z0-9_]{3,24}"
          defaultValue={s.fields?.username} autoComplete="username" />
        <span className="hint">Permanent. Letters, numbers and underscore only. This becomes your /join/@username link.</span>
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
      {providers.length > 0 && (
        <div className="grid gap-2">
          <OAuthButtons providers={providers} next="/setup" divider="or skip the password"
            beforeStart={async () => {
              const r = await prepareOAuth(new FormData(formRef.current!));
              if (r.under13) { setOauthUnder13(true); return "Riders under 13 join through a parent."; }
              if (r.field) document.getElementById(r.field === "age_group" ? "age-legend" : r.field)?.focus();
              return r.error ?? null;
            }} />
          <p className="hint">Fill in your email, name and age above first. The Google or Apple account must use the invite&rsquo;s email.</p>
        </div>
      )}
    </form>
  );
}

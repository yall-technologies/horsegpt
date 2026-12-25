"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { sendJoinCode } from "../actions/send-join-code";
import type { PhoneState } from "../domain/phone-actions-shared";
import { PhoneInput } from "./phone-input";
import type { Country } from "../domain/phone";
import { CodeStep } from "./code-step";
import { Button } from "@core/ui";
import { trackAttrs } from "@features/admin-support";
import { AGE_GROUPS } from "@features/trust-safety";
import { TurnstileField } from "./turnstile-field";

// Invite sign-up with a cell number (Admin switch phone_signin). The number is the account's ID: one account per number.
// Email is optional. Riders under 18 are welcome; under 13, a parent sets the account up.
export function JoinPhoneForm({ code, phoneHint, countries, siteKey = "" }: { code: string; phoneHint: string | null; countries: readonly Country[]; siteKey?: string }) {
  const [s, send, pending] = useActionState<PhoneState, FormData>(sendJoinCode, {});
  const [backAt, setBackAt] = useState(0);
  const bad = (f: string) => s.field === f || undefined;
  const big = "input min-h-14 text-[17px] md:min-h-12 md:text-base";
  if (s.under13) return (
    <div className="grid gap-4" role="status">
      <h2>A parent or guardian sets this up</h2>
      <p>Riders under 13 are welcome on HorseGPT. The law asks us to get a parent&rsquo;s permission first, so a parent or guardian makes the account and manages it for you. We didn&rsquo;t save anything you typed.</p>
      <p>Show this to your parent or guardian and ask them to open <Link href="/legal/parent-accounts">Accounts for riders under 13</Link>.</p>
    </div>
  );
  if (s.sent && (s.sentAt ?? 0) > backAt) return <CodeStep sent={s.sent} sentAt={s.sentAt} join onChangeNumber={() => setBackAt(s.sentAt ?? Date.now())} />;
  return (
    <form action={send} className="grid gap-5" noValidate {...trackAttrs("signup_started", { surface: "phone" })}>
      <input type="hidden" name="code" value={code} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {phoneHint && <p className="notice">This invite was sent to the number ending <span className="font-semibold tabular-nums">{phoneHint}</span>.</p>}
      <PhoneInput countries={countries} defaultPhone={s.fields?.phone} defaultCountry={s.fields?.country} invalid={bad("phone")}
        hint="Use the number this invite was sent to. It's how you'll sign in. We'll text it a 6-digit code." />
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
        <legend className="font-semibold">How old are you?</legend>
        <div className="flex flex-wrap gap-x-6">
          {AGE_GROUPS.map(([k, l]) => (
            <label key={k} className="flex min-h-12 items-center gap-2">
              <input type="radio" name="age_group" value={k} defaultChecked={s.fields?.age_group === k} />{l}
            </label>
          ))}
        </div>
        <span className="hint">Riders of every age are welcome. Under 13, a parent sets up the account.</span>
      </fieldset>
      <div className="field">
        <label htmlFor="email">Email <span className="font-normal text-muted">(optional)</span></label>
        <input id="email" name="email" type="email" autoComplete="email" className={big} defaultValue={s.fields?.email}
          aria-invalid={bad("email")} aria-describedby="email-hint" />
        <span className="hint" id="email-hint">For receipts and account notices. You can add it later.</span>
      </div>
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" className={big} required minLength={3} maxLength={24} pattern="[a-z0-9_]{3,24}"
          defaultValue={s.fields?.username} autoComplete="username" />
        <span className="hint">Permanent. Letters, numbers and underscore only. This becomes your /join/@username link.</span>
      </div>
      <label className="flex min-h-12 items-start gap-2">
        <input type="checkbox" name="sms_transactional" value="1" required defaultChecked />
        <span>I agree to receive account texts, including the sign-in code. This one is required.</span>
      </label>
      <label className="flex min-h-12 items-start gap-2">
        <input type="checkbox" name="sms_marketing" value="1" />
        <span>Optional: send me barn news and offers by text. I can turn this off later.</span>
      </label>
      <TurnstileField siteKey={siteKey} />
      <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending code…" : "Text me a code"}
      </Button>
    </form>
  );
}

// Used invite, half-done sign-up: the same number can finish by typing a new code. Number only.
export function ResumeJoinForm({ code, countries, siteKey = "" }: { code: string; countries: readonly Country[]; siteKey?: string }) {
  const [s, send, pending] = useActionState<PhoneState, FormData>(sendJoinCode, {});
  const [backAt, setBackAt] = useState(0);
  if (s.sent && (s.sentAt ?? 0) > backAt) return <CodeStep sent={s.sent} sentAt={s.sentAt} join onChangeNumber={() => setBackAt(s.sentAt ?? Date.now())} />;
  return (
    <form action={send} className="grid gap-4 border-t border-line pt-5" noValidate>
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="resume" value="1" />
      <h2 className="text-[20px]">Started joining with your cell number?</h2>
      <p className="text-muted">If you stopped before typing the code, type your number here and we&rsquo;ll text you a new one.</p>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <PhoneInput countries={countries} id="resume-phone" defaultPhone={s.fields?.phone} defaultCountry={s.fields?.country} invalid={s.field === "phone" || undefined}
        hint="The number you joined with." />
      <TurnstileField siteKey={siteKey} />
      <Button type="submit" variant="secondary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">
        {pending ? "Sending code…" : "Finish here"}
      </Button>
    </form>
  );
}

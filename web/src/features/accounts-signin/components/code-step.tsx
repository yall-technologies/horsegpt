"use client";
import Link from "next/link";
import { useActionState, useRef } from "react";
import { resendCode } from "../actions/resend-code";
import { verifyPhoneCode } from "../actions/verify-phone-code";
import type { PhoneState } from "../domain/phone-actions-shared";
import { formatPhone, lastFour } from "../domain/phone";
import { Button } from "@core/ui";
import { CodeEntry, useCountdown } from "./code-entry";

const emailHref = (next?: string) => `/sign-in?${new URLSearchParams({ ...(next ? { next } : {}), method: "email" })}`;

// Step 2 of phone sign-in or sign-up: type the 6-digit code we texted. Sends itself when all 6 are in.
export function CodeStep({ sent, sentAt, next, join, onChangeNumber }:
  { sent: string; sentAt?: number; next?: string; join?: boolean; onChangeNumber: () => void }) {
  const [v, verify, checking] = useActionState<PhoneState, FormData>(verifyPhoneCode, {});
  const [r, resend, resending] = useActionState<PhoneState, FormData>(resendCode, {});
  const form = useRef<HTMLFormElement>(null);
  const lastSent = Math.max(sentAt ?? 0, r.sentAt ?? 0);
  const wait = useCountdown(lastSent || undefined);
  const error = v.error ?? r.error;
  return (
    <div className="grid gap-5">
      <div className="grid gap-1">
        <h2 className="text-[22px]">Type the code we texted you</h2>
        <p className="text-muted">
          {join ? "We sent a 6-digit code to " : "If this number is on a HorseGPT account, a 6-digit code is on its way to "}
          <span className="font-semibold text-ink tabular-nums">{formatPhone(sent)}</span>.
        </p>
        {!join && (
          <p className="text-muted">
            No text after a minute? The number may not be on your account yet.{" "}
            <Link href={emailHref(next)} className="tap-link">Sign in with email instead</Link>
          </p>
        )}
      </div>
      {error && <p role="alert" className="error-box">{error}</p>}
      {r.sentAt && !r.error && <p role="status" className="notice">New code sent to the number ending in {lastFour(sent)}. Use the newest text.</p>}
      <form ref={form} action={verify} className="grid gap-5" noValidate>
        <input type="hidden" name="sent" value={sent} />
        <input type="hidden" name="sentAt" value={String(lastSent)} />
        {next && <input type="hidden" name="next" value={next} />}
        {join && <input type="hidden" name="join" value="1" />}
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">Code</legend>
          <CodeEntry invalid={v.field === "code"} describedBy="code-hint" resetKey={`${v.error ?? ""}${r.sentAt ?? ""}`}
            onFull={() => { if (!checking) form.current?.requestSubmit(); }} />
          <span id="code-hint" className="hint">Paste it or type it. Codes stop working after 10 minutes.</span>
        </fieldset>
        <Button type="submit" variant="primary" disabled={checking} className="w-full sm:w-auto sm:justify-self-start">
          {checking ? "Checking…" : join ? "Finish joining" : "Sign in"}
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <form action={resend}>
          <input type="hidden" name="sent" value={sent} />
          {join && <input type="hidden" name="join" value="1" />}
          <button type="submit" disabled={wait > 0 || resending} aria-live="polite"
            className="min-h-12 font-semibold text-teal underline underline-offset-[3px] disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">
            {resending ? "Sending…" : wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
          </button>
        </form>
        <button type="button" onClick={onChangeNumber} className="min-h-12 font-semibold text-teal underline underline-offset-[3px]">Use a different number</button>
      </div>
    </div>
  );
}

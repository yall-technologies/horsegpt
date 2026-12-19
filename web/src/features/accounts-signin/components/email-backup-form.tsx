"use client";
import { useActionState } from "react";
import Link from "next/link";
import { addBackupEmail, type EmailBackupState } from "../actions/add-backup-email";
import { Button } from "@/components/ui";

export function EmailBackupForm({ defaultEmail }: { defaultEmail: string }) {
  const [s, send, pending] = useActionState<EmailBackupState, FormData>(addBackupEmail, {});
  return (
    <form action={send} className="grid gap-5" noValidate>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="field">
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" className="input min-h-14 text-[17px] md:min-h-12 md:text-base"
          defaultValue={s.email ?? defaultEmail} aria-invalid={s.error ? true : undefined} aria-describedby="email-hint" />
        <span className="hint" id="email-hint">We&rsquo;ll send a link to this address. Tap it to confirm.</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving…" : "Add email"}</Button>
        <Link href="/setup" className="inline-flex min-h-12 items-center font-semibold">Skip for now</Link>
      </div>
    </form>
  );
}

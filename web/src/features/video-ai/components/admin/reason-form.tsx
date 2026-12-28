"use client";
import { useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useReasonMin } from "@features/admin-support";
import { Button, type ButtonVariant } from "@core/ui/button";
import { Field, TextInput } from "@/components/care/fields";

export type Answer = { ok: true } | { ok: false; error: string };
type Press = { label: string; variant?: ButtonVariant; value?: string };
type Props = { action: (f: FormData) => Promise<Answer>; buttons: Press[]; done: string; hidden?: Record<string, string>; children?: ReactNode };
const REASON_MAX = 500;

/** One staff save: its fields, the reason for the log, and what happened. What was typed stays on the screen. */
export function ReasonForm({ action, buttons, done, hidden, children }: Props) {
  const id = useId();
  const min = useReasonMin();
  const [result, setResult] = useState<Answer | null>(null);
  const [busy, start] = useTransition();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setResult(null);
    start(async () => {
      try { setResult(await action(f)); }
      catch { setResult({ ok: false, error: "That didn't save. Check your signal and try again." }); }
    });
  };
  return (
    <form method="post" onSubmit={send} className="grid gap-3">
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Field label="Reason" htmlFor={`${id}-reason`} hint={`At least ${min} letters. It goes in the log.`}>
        <TextInput id={`${id}-reason`} name="reason" required minLength={min} maxLength={REASON_MAX} aria-describedby={`${id}-reason-hint`} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => <Button key={b.label} type="submit" name="answer" value={b.value ?? ""} variant={b.variant ?? "primary"} disabled={busy} aria-busy={busy}>{busy ? "Working…" : b.label}</Button>)}
      </div>
      {result && !result.ok && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{result.error}</p>}
      <p role="status" aria-live="polite" className={result?.ok ? "rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2 font-semibold" : "sr-only"}>{result?.ok ? done : ""}</p>
    </form>
  );
}

"use client";
import { startTransition, useActionState, useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui";
import { useReasonMin } from "./reason-min";

const BARE_6000 = 6000;
export type FormState = { error?: string; done?: string };
type Btn = { value: string; label: string; variant?: ButtonVariant; confirm?: string };

// A decision with a written reason: the reason box, then one or more buttons. Buttons with `confirm`
// need a second tap. Errors keep what was typed; a double tap can't send twice.
export function ReasonForm({ action, hidden, buttons, reasonLabel = "Reason (saved in the audit log)", reasonHint,
  minReason, maxReason = 500, rows = 2, idPrefix, children }: {
  action: (s: FormState, f: FormData) => Promise<FormState>; hidden: Record<string, string>; buttons: Btn[];
  reasonLabel?: string; reasonHint?: string; minReason?: number; maxReason?: number; rows?: number; idPrefix?: string; children?: ReactNode;
}) {
  const liveMin = useReasonMin();
  const min = minReason ?? liveMin;
  const [s, run, pending] = useActionState<FormState, FormData>(action, {});
  const [armed, setArmed] = useState<string | null>(null);
  const auto = useId();
  const id = idPrefix ?? auto;
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), BARE_6000);
    return () => clearTimeout(t);
  }, [armed]);
  if (s.done) return <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok">{s.done}</p>;
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
      // Sent by hand (not the form action prop) so a failed save keeps every word that was typed.
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      startTransition(() => run(fd));
    }} className="grid gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {children}
      <div className="field">
        <label htmlFor={`${id}-reason`}>{reasonLabel}</label>
        <textarea id={`${id}-reason`} name="reason" className="input" rows={rows} required minLength={min} maxLength={maxReason}
          aria-describedby={reasonHint ? `${id}-hint` : undefined} />
        {reasonHint && <span id={`${id}-hint`} className="hint">{reasonHint}</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => (
          <Button key={b.value} type="submit" name="action" value={b.value} variant={b.variant ?? "secondary"} disabled={pending}
            aria-live="polite"
            onClick={(e) => {
              if (b.confirm && armed !== b.value) { e.preventDefault(); setArmed(b.value); }
            }}>
            {pending ? "Saving…" : armed === b.value && b.confirm ? b.confirm : b.label}
          </Button>
        ))}
      </div>
    </form>
  );
}

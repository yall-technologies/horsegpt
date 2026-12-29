"use client";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "@/components/community/action-form";
import { Button, type ButtonSize, type ButtonVariant } from "@core/ui/button";
import { ConfirmButton } from "@core/ui/confirm-button";
import { buttonClass } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import type { IconName } from "@core/ui/icons";

const NOT_SENT = "That didn't save. Check your signal and try again.";
/**
 * One form or one button that saves. A refusal keeps what was typed; what happened is said right under it.
 * `also`: a second button that sends the same boxes with another answer; the last value under its name wins.
 * `after`: keep the boxes as they are, clear them for the next one, or show only the result.
 */
export function BizForm({ action, submit, hidden, after = "keep", variant = "primary", size, icon, sure, label, also, className, children }: {
  action: (prev: ActionResult, f: FormData) => Promise<ActionResult>; submit: string; hidden?: Record<string, string | null | undefined>; after?: "keep" | "clear" | "done";
  variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; sure?: string; label?: string; also?: { label: string; name: string; value: string }; className?: string; children?: ReactNode;
}) {
  const [said, run, busy] = useActionState(async (prev: ActionResult, f: FormData): Promise<ActionResult> => {
    // No signal or a server fault: say so here, and keep what was typed. A move to another page still goes through.
    try { return await action(prev, f); } catch (e) { unstable_rethrow(e); return { ok: false, message: NOT_SENT }; }
  }, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (said?.ok && after === "clear") form.current?.reset(); }, [said, after]);
  // React empties a form after every action; sent by hand so an answer keeps what was typed.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(data));
  };
  const line = <p role={said && !said.ok ? "alert" : "status"} className={cx("text-[15px] empty:hidden", said && !said.ok ? "error-box" : "font-semibold text-ok")}>{said?.message}</p>;
  if (said?.ok && after === "done") return line;
  return (
    <form ref={form} action={run} onSubmit={onSubmit} aria-busy={busy} className={cx("grid grid-cols-[minmax(0,1fr)] gap-3", className)}>
      {Object.entries(hidden ?? {}).map(([k, v]) => (v == null ? null : <input key={k} type="hidden" name={k} value={v} />))}
      {children}
      {line}
      {sure ? <ConfirmButton label={busy ? "Working…" : submit} confirmLabel={sure} className={buttonClass(variant, size, "justify-self-start")} />
        : <Button type="submit" variant={variant} size={size} icon={icon} disabled={busy} aria-label={label} className="justify-self-start max-sm:justify-self-stretch">{busy ? "Working…" : submit}</Button>}
      {also && <Button type="submit" name={also.name} value={also.value} size={size} disabled={busy} className="justify-self-start max-sm:justify-self-stretch">{also.label}</Button>}
    </form>
  );
}

"use client";
import { useActionState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";

export type ActionResult = { ok: boolean; message: string } | null;

// A plain form posting to a server action, with a busy button and a spoken result line.
// Works for small writes (votes, claims of events, replies). Hidden values go in `hidden`.
export function ActionForm({ action, submit, variant = "primary", hidden, children, className, buttonClassName, extraButtons }: {
  action: (prev: ActionResult, f: FormData) => Promise<ActionResult>; submit: ReactNode; variant?: ButtonVariant;
  hidden?: Record<string, string>; children?: ReactNode; className?: string; buttonClassName?: string; extraButtons?: ReactNode;
}) {
  const [result, run, pending] = useActionState(action, null);
  if (result?.ok) {
    return (
      <p role="status" aria-live="polite" className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2.5 font-semibold text-ink">
        <Icon name="check" className="mt-0.5 shrink-0 text-ok" />{result.message}
      </p>
    );
  }
  return (
    <form action={run} className={cx("grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {result && !result.ok && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{result.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={variant} disabled={pending} aria-busy={pending} className={buttonClassName}>{pending ? "Working…" : submit}</Button>
        {extraButtons}
      </div>
    </form>
  );
}

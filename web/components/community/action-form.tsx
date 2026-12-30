"use client";
import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { SaidLines } from "@/components/care/said-lines";
import type { Said } from "@/lib/coggins-saved";

export type ActionResult = ({ ok: boolean } & Said) | null;

// A plain form posting to a server action, with a busy button and a spoken result line.
// Works for small writes (votes, claims of events, replies). Hidden values go in `hidden`.
export function ActionForm({ action, submit, variant = "primary", hidden, children, className, buttonClassName, extraButtons }: {
  action: (prev: ActionResult, f: FormData) => Promise<ActionResult>; submit: ReactNode; variant?: ButtonVariant;
  hidden?: Record<string, string>; children?: ReactNode; className?: string; buttonClassName?: string; extraButtons?: ReactNode;
}) {
  const [result, run, pending] = useActionState(action, null);
  // React clears a form after every action run; post by hand so an error keeps what the member picked.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(f));
  };
  if (result?.ok) {
    return (
      <p role="status" aria-live="polite" className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2.5 font-semibold text-ink", result.warn ? "border-error-line bg-error-soft" : "border-ok-line bg-ok-soft")}>
        <Icon name={result.warn ? "alert" : "check"} className={cx("mt-0.5 shrink-0", result.warn ? "text-error" : "text-ok")} /><SaidLines said={result} />
      </p>
    );
  }
  return (
    <form action={run} onSubmit={onSubmit} className={cx("grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      {result && !result.ok && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2 font-semibold">{result.message}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant={variant} disabled={pending} aria-busy={pending} className={buttonClassName}>{pending ? "Working…" : submit}</Button>
        {extraButtons}
      </div>
    </form>
  );
}

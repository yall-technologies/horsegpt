"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { FormNote } from "@/components/care/fields";
import { cx } from "@/components/ui/cx";

// A form wired to a server action that returns { ok, message }. Shows "Saving…" at once, then the result in words
// (read out by screen readers). Clears itself after a save when reset is set. No full page reload.
export type ActResult = { ok: boolean; message: string } | null;
export type Act = (prev: ActResult, f: FormData) => Promise<ActResult>;

export function ActForm({ action, hidden, submit, variant = "primary", size = "md", reset, children, className, note = true, inline }: {
  action: Act; hidden?: Record<string, string>; submit: ReactNode; variant?: ButtonVariant; size?: ButtonSize; reset?: boolean;
  children?: ReactNode; className?: string; note?: boolean; inline?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [result, run, pending] = useActionState<ActResult, FormData>(async (prev, fd) => {
    try { return await action(prev, fd); } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
  }, null);
  useEffect(() => { if (reset && result?.ok) ref.current?.reset(); }, [result, reset]);
  return (
    <form ref={ref} action={run} className={cx(inline ? "flex flex-wrap items-center gap-2" : "grid gap-3", className)} aria-busy={pending}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className={cx(!inline && "flex flex-wrap items-center gap-3")}>
        <Button type="submit" variant={variant} size={size} disabled={pending} className={cx(!inline && "w-full md:w-auto")}>
          {pending ? "Saving…" : submit}
        </Button>
      </div>
      {note && <FormNote result={result} />}
    </form>
  );
}

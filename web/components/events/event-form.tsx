"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button, type ButtonVariant, type ButtonSize } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";
import type { FormResult } from "@/app/(app)/events/actions";

// A form posting to an events server action. Keeps the form after it runs and says what happened in words.
// The page re-reads its data (the action revalidates it), so lists update in place.
export function EventForm({ action, submit, variant = "primary", size = "md", hidden, children, className, buttonClassName, inline, autoFocusSubmit }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; submit: ReactNode; variant?: ButtonVariant; size?: ButtonSize;
  hidden?: Record<string, string>; children?: ReactNode; className?: string; buttonClassName?: string; inline?: boolean; autoFocusSubmit?: boolean;
}) {
  const [result, run, pending] = useActionState(action, null);
  const submitRef = useRef<HTMLButtonElement>(null);
  // A link from chat can ask for this button to be ready: put the cursor on it once the page has loaded.
  useEffect(() => { if (autoFocusSubmit) submitRef.current?.focus({ preventScroll: false }); }, [autoFocusSubmit]);
  return (
    <form action={run} className={cx(inline ? "flex flex-wrap items-center gap-2" : "grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Button type="submit" ref={submitRef} variant={variant} size={size} disabled={pending} aria-busy={pending} className={cx(!inline && "justify-self-start", buttonClassName)}>
        {pending ? "Working…" : submit}
      </Button>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2 text-[15.5px] font-semibold",
          result.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft", inline && "basis-full")}>
          <Icon name={result.ok ? "check" : "alert"} className={cx("mt-0.5 shrink-0", result.ok ? "text-ok" : "text-error")} />{result.message}
        </p>
      )}
    </form>
  );
}

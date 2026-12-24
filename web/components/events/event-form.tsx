"use client";
import { SureButton } from "@core/ui/confirm-button";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant, type ButtonSize } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import type { FormResult } from "@/app/(app)/events/actions";

// A form posting to an events server action. Keeps the form after it runs and says what happened in words.
// The page re-reads its data (the action revalidates it), so lists update in place.
export function EventForm({ action, submit, variant = "primary", size = "md", hidden, children, className, buttonClassName, inline, autoFocusSubmit, sure = null }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; submit: ReactNode; variant?: ButtonVariant; size?: ButtonSize;
  hidden?: Record<string, string>; children?: ReactNode; className?: string; buttonClassName?: string; inline?: boolean; autoFocusSubmit?: boolean; sure?: string | null;
}) {
  const [result, run, pending] = useActionState(action, null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // React clears a form after every action run. Post by hand instead, so a "fix this" answer keeps what the
  // member picked; clear it only after it went through.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(f));
  };
  useEffect(() => { if (result?.ok) formRef.current?.reset(); }, [result]);
  // A link from chat can ask for this button to be ready: put the cursor on it once the page has loaded.
  useEffect(() => { if (autoFocusSubmit) submitRef.current?.focus({ preventScroll: false }); }, [autoFocusSubmit]);
  return (
    <form ref={formRef} action={run} onSubmit={onSubmit} className={cx(inline ? "flex flex-wrap items-center gap-2" : "grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <SureButton type="submit" again={sure} ref={submitRef} variant={variant} size={size} disabled={pending} aria-busy={pending} className={cx(!inline && "justify-self-start", buttonClassName)}>
        {pending ? "Working…" : submit}
      </SureButton>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={cx("flex items-start gap-2 rounded-[12px] border px-3 py-2 text-[15.5px] font-semibold",
          result.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft", inline && "basis-full")}>
          <Icon name={result.ok ? "check" : "alert"} className={cx("mt-0.5 shrink-0", result.ok ? "text-ok" : "text-error")} />{result.message}
        </p>
      )}
    </form>
  );
}

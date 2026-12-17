"use client";
import { useActionState, useTransition, type FormEvent } from "react";
import { useFormStatus } from "react-dom";
import { Icon, buttonClass, cx, type ButtonVariant, type IconName } from "@/components/ui";

// Small shared pieces for the travel and connect forms.

/** The result line under a form: words and an icon, read out by screen readers. */
export function Note({ result }: { result: { ok: boolean; message: string } | null }) {
  return (
    <p role={result && !result.ok ? "alert" : "status"} aria-live="polite"
      className={cx(!result && "sr-only", result && "flex items-start gap-2 rounded-[12px] border px-3 py-2",
        result && (result.ok ? "border-[#B9D8BF] bg-ok-soft" : "border-[#E7B8B1] bg-error-soft"))}>
      {result && <Icon name={result.ok ? "check" : "alert"} size={18} className={cx("mt-0.5 shrink-0", result.ok ? "text-ok" : "text-error")} />}
      {result ? <span>{result.message}</span> : ""}
    </p>
  );
}

/** Submit button that says it's working while the form is sending. */
export function Submit({ children, busy, variant = "primary", icon, className, name, value, pending: forced }: {
  children: React.ReactNode; busy: string; variant?: ButtonVariant; icon?: IconName; className?: string; name?: string; value?: string; pending?: boolean;
}) {
  const status = useFormStatus();
  const pending = forced ?? status.pending;
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending || undefined} className={buttonClass(variant, "md", className)}>
      {icon && <Icon name={icon} size={20} />}
      {pending ? busy : children}
    </button>
  );
}

/**
 * Like useActionState, plus an onSubmit that sends the form without React's automatic reset, so a form that
 * comes back with an error keeps everything the member typed. Keep action={run} on the form too: without
 * script the browser still posts it.
 */
export function useKeepForm<S>(action: (s: Awaited<S>, f: FormData) => Promise<S>, initial: Awaited<S>) {
  const [state, run, busy] = useActionState<S, FormData>(action, initial);
  const [moving, start] = useTransition();
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    start(() => run(fd));
  };
  return { state, run, onSubmit, pending: busy || moving };
}

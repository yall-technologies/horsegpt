"use client";
import { startTransition, useActionState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonVariant, type ButtonSize } from "@/components/ui/button";
import { cx } from "@/components/ui/cx";
import { Icon } from "@/components/ui/icons";

export type OfficeResult = { ok: boolean; message: string; at?: number } | null;

// A form for the show office: posts to a server action, keeps working after a save (clears itself when
// `reset` is on), and says what happened in words. Hidden values go in `hidden`.
export function OfficeForm({ action, submit, variant = "primary", size = "md", hidden, children, className, reset = true, inline, label }: {
  action: (prev: OfficeResult, f: FormData) => Promise<OfficeResult>; submit: ReactNode; variant?: ButtonVariant; size?: ButtonSize;
  hidden?: Record<string, string>; children?: ReactNode; className?: string; reset?: boolean; inline?: boolean; label?: string;
}) {
  const [result, run, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (result?.ok && reset) ref.current?.reset(); }, [result, reset]);
  // React clears a form after every action run, even with reset off. Post by hand so a "fix this"
  // answer (or reset={false}) keeps what the office typed.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => run(f));
  };
  return (
    <form ref={ref} action={run} onSubmit={onSubmit} aria-label={label} className={cx(inline ? "flex flex-wrap items-end gap-2" : "grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className={cx("flex flex-wrap items-center gap-2", inline && "contents")}>
        <Button type="submit" variant={variant} size={size} disabled={pending} aria-busy={pending}>{pending ? "Working…" : submit}</Button>
      </div>
      <p role="status" aria-live="polite" className={cx(!result && "sr-only", inline && "basis-full",
        result && (result.ok ? "flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2 font-semibold"
          : "rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold"))}>
        {result ? <>{result.ok && <Icon name="check" className="mt-0.5 shrink-0 text-ok" />}{result.message}</> : ""}
      </p>
    </form>
  );
}

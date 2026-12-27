"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { cx } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import type { FormResult } from "../domain/form";

/** A Marketplace form: what was typed stays when saving fails, and the answer is read out under it. */
export function AdActForm({ action, children, className = "grid gap-3", label, clear }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; children: ReactNode; className?: string; label?: string; clear?: boolean;
}) {
  const [r, run, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (clear && r?.ok) form.current?.reset(); }, [clear, r]);
  return (
    <form ref={form} action={run} onSubmit={keepTyped(run)} className={className} aria-label={label} aria-busy={pending}>
      {children}
      <p role="status" aria-live="polite" className={cx(!r && "sr-only", r && "rounded-[12px] border px-3 py-2 text-[15px] font-semibold",
        r && (r.ok ? "border-ok-line bg-ok-soft" : "border-error-line bg-error-soft"))}>{pending ? "Working…" : r?.message ?? ""}</p>
    </form>
  );
}

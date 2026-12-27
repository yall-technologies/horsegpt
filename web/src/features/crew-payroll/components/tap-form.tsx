"use client";
import { useActionState } from "react";
import type { FormResult } from "@core/forms/read";
import { Button, type ButtonVariant } from "@core/ui/button";

/** One button for one step that can be taken back. The answer shows under it and the button stays. */
export function TapForm({ action, hidden, label, about, variant = "secondary" }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; hidden: Record<string, string>; label: string; about?: string; variant?: ButtonVariant;
}) {
  const [result, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="inline-grid justify-items-start gap-1">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <Button type="submit" size="sm" variant={variant} disabled={pending} aria-label={about ? `${label}: ${about}` : undefined}>{pending ? "Working…" : label}</Button>
      {result && <p role={result.ok ? "status" : "alert"} className="max-w-prose text-[15px] font-semibold">{result.message}</p>}
    </form>
  );
}

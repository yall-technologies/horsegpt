"use client";
import { useActionState, type ReactNode } from "react";
import type { AdminState } from "@/app/(app)/admin/directory/actions";
import { Button } from "@/components/ui";

// One small form around a directory admin action: shows "saved" or the reason it was refused, right under the button.
export function AdminActionForm({ action, children, submit, variant = "primary", className }: {
  action: (s: AdminState, f: FormData) => Promise<AdminState>;
  children: ReactNode; submit: string; variant?: "primary" | "secondary" | "ghost"; className?: string;
}) {
  const [state, run, busy] = useActionState(action, null);
  return (
    <form action={run} className={className ?? "grid gap-3"}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant={variant} disabled={busy}>{busy ? "Saving…" : submit}</Button>
        {state?.ok && <p role="status" className="font-semibold text-ok">{state.ok}</p>}
        {state?.error && <p role="alert" className="error-box">{state.error}</p>}
      </div>
    </form>
  );
}

export function ReasonField({ id }: { id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>Why (kept in the change log)</label>
      <input id={id} name="reason" required minLength={3} maxLength={500} className="input" placeholder="For example: owner called with new phone" />
    </div>
  );
}

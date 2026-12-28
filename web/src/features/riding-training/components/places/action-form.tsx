"use client";
import { useActionState, type ReactNode } from "react";
import { Button, type ButtonVariant } from "@core/ui/button";
import type { IconName } from "@core/ui/icons";
import { FormNote } from "@/components/care/fields";
import type { FormResult } from "../../data/action-shared";

type Action = (prev: FormResult, f: FormData) => Promise<FormResult>;

/** A form that calls one action and says in words whether it saved. */
export function ActionForm({ action, submit, icon, variant = "primary", disabled, className, children }: {
  action: Action; submit: ReactNode; icon?: IconName; variant?: ButtonVariant; disabled?: boolean; className?: string; children?: ReactNode;
}) {
  const [result, run, pending] = useActionState<FormResult, FormData>(async (prev, f) => {
    try { return await action(prev, f); } catch { return { ok: false, message: "No signal. Nothing was saved: try again." }; }
  }, null);
  return (
    <form action={run} className={className ?? "grid gap-3"}>
      {children}
      <div><Button type="submit" variant={variant} icon={icon} disabled={pending || disabled}>{pending ? "Saving…" : submit}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

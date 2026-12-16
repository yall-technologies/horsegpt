"use client";
import { useActionState } from "react";
import type { FormResult } from "@/app/(app)/travel/actions";
import type { ButtonVariant, IconName } from "@/components/ui";
import { Note, Submit } from "./ui";

// One button that runs a server action and shows the plain-words result under it.
export function ActionButton({ action, hidden, label, busy, icon, variant = "secondary", initial = null }: {
  action: (s: FormResult, f: FormData) => Promise<FormResult>; hidden: Record<string, string>; label: string; busy: string;
  icon?: IconName; variant?: ButtonVariant; initial?: FormResult;
}) {
  const [s, run] = useActionState<FormResult, FormData>(action, initial);
  return (
    <form action={run} className="grid gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {!(s?.ok) && <Submit busy={busy} icon={icon} variant={variant} className="justify-self-start">{label}</Submit>}
      <Note result={s} />
    </form>
  );
}

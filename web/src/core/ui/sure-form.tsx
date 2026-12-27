"use client";
import { useActionState } from "react";
import type { FormResult } from "@core/forms/read";
import { buttonClass } from "./button";
import { ConfirmButton } from "./confirm-button";

/** One button that removes something: a second tap is needed, and the answer shows under it. */
export function SureForm({ action, hidden, label, sure }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; hidden: Record<string, string>; label: string; sure: string;
}) {
  const [result, run] = useActionState(action, null);
  return (
    <form action={run} className="inline-grid justify-items-start gap-1 justify-self-start">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <ConfirmButton label={label} confirmLabel={sure} className={buttonClass("ghost", "sm", "text-error")} />
      {result && <p role={result.ok ? "status" : "alert"} className="text-[15px] font-semibold">{result.message}</p>}
    </form>
  );
}

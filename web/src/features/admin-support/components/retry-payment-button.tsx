"use client";
import { useActionState } from "react";
import { retryPayment } from "@features/plans-billing";
import { Button } from "@core/ui";
import type { FormState } from "./reason-form";

export function RetryPaymentButton({ id }: { id: string }) {
  const [s, run, busy] = useActionState<FormState, FormData>(retryPayment, {});
  return (
    <form action={run} className="grid justify-items-start gap-1">
      <input type="hidden" name="transfer" value={id} />
      <Button type="submit" size="sm" disabled={busy}>{busy ? "Asking…" : "Ask again"}</Button>
      {(s.error ?? s.done) && <p role={s.error ? "alert" : "status"} className={s.error ? "text-error" : "text-ok"}>{s.error ?? s.done}</p>}
    </form>
  );
}

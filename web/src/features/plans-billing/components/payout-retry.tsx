"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { retryPayoutAction } from "../services/retry-payout-action";

export function PayoutRetry({ id, amount }: { id: string; amount: string }) {
  const [state, run, pending] = useActionState(retryPayoutAction, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send it again"}<span className="sr-only">: {amount}</span></Button>
      {state?.error && <p role="alert" className="text-[15px] text-error">{state.error}</p>}
    </form>
  );
}

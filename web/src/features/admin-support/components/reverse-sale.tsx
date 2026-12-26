"use client";
import { useRouter } from "next/navigation";
import { ReasonForm, type FormState } from "./reason-form";

const FAILED = "It didn't go through. Nothing was changed.";

/** Undoes one sale in the books: the seller's and inviters' shares are cancelled or taken off their next payout. */
export function ReverseSale({ id }: { id: string }) {
  const router = useRouter();
  async function reverse(_: FormState, form: FormData): Promise<FormState> {
    const res = await fetch("/wallet/reverse", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tx_id: id, reason: String(form.get("reason") ?? "") }),
    }).catch(() => null);
    if (!res?.ok) return { error: ((await res?.json().catch(() => null)) as { error?: string } | null)?.error ?? FAILED };
    router.refresh();
    return { done: "Undone. The shares from it were cancelled." };
  }
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-teal-dark">Undo this sale</summary>
      <ReasonForm action={reverse} hidden={{}} buttons={[{ value: "reverse", label: "Undo sale", variant: "danger", confirm: "Tap again to undo" }]} />
    </details>
  );
}

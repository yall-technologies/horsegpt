"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { releaseSale } from "../actions/release-sale";
import type { PayStep, SaleDone } from "../domain/order-release";

function Said({ r }: { r: SaleDone }) {
  return <p role="status" aria-live="polite" className={r ? "text-[15px] font-semibold" : "sr-only"}>{r?.message ?? ""}</p>;
}

function ReleaseForm({ order }: { order: string }) {
  const [sure, setSure] = useState(false);
  const [r, run, pending] = useActionState(releaseSale, null);
  if (!sure) return <Button type="button" variant="primary" onClick={() => setSure(true)}>Release to the seller</Button>;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="order" value={order} />
      <p className="text-[15px]">The seller gets paid after this. Only release it once you have the horse.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={pending}>{pending ? "Releasing…" : "Yes, release it"}</Button>
        <Button type="button" variant="ghost" onClick={() => setSure(false)}>Not yet</Button>
      </div>
      <Said r={r} />
    </form>
  );
}

function SettleButton({ order }: { order: string }) {
  const router = useRouter();
  const [note, setNote] = useState<SaleDone>(null);
  const [busy, setBusy] = useState(false);
  async function settle() {
    setBusy(true);
    const res = await fetch("/market/settle", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID() },
      body: JSON.stringify({ order_id: order }),
    }).catch(() => null);
    const reply = (await res?.json().catch(() => null)) as { error?: string } | null;
    setNote({ ok: Boolean(res?.ok), message: res?.ok ? "Sale settled." : reply?.error ?? "The sale couldn't settle. Try again." });
    setBusy(false);
    if (res?.ok) router.refresh();
  }
  return (
    <div className="grid gap-2">
      <div><Button type="button" variant="primary" disabled={busy} onClick={() => void settle()}>{busy ? "Settling…" : "Settle the sale"}</Button></div>
      <Said r={note} />
    </div>
  );
}

// The buttons on a card sale. Problems are reported on the deal page, and staff decide them on the desk.
const FORMS: Record<PayStep, (p: { order: string }) => React.ReactNode> = { release: ReleaseForm, settle: SettleButton };

export function SaleActions({ order, steps }: { order: string; steps: PayStep[] }) {
  return <div className="grid gap-2">{steps.map((s) => { const Form = FORMS[s]; return <Form key={s} order={order} />; })}</div>;
}

"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@core/ui";
import { decideSale } from "../actions/decide-sale";
import { releaseSale } from "../actions/release-sale";
import { reportSaleProblem } from "../actions/report-sale-problem";
import type { SaleDone, SaleStep } from "../domain/order-release";

const REASON_MAX = 1000;
type StepProps = { order: string; freezes: boolean };

function Said({ r }: { r: SaleDone }) {
  return <p role="status" aria-live="polite" className={r ? "text-[15px] font-semibold" : "sr-only"}>{r?.message ?? ""}</p>;
}

function Reason({ id, label }: { id: string; label: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} name="reason" required maxLength={REASON_MAX} className="input min-h-24 py-3 text-[16.5px]" />
    </div>
  );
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

function ProblemForm({ order, freezes }: StepProps) {
  const [r, run, pending] = useActionState(reportSaleProblem, null);
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Report a problem</summary>
      <form action={run} className="grid gap-2">
        <input type="hidden" name="order" value={order} />
        <Reason id={`problem-${order}`} label="What went wrong?" />
        <div><Button type="submit" disabled={pending}>{pending ? "Sending…" : freezes ? "Put the sale on hold" : "Send the problem"}</Button></div>
        <Said r={r} />
      </form>
    </details>
  );
}

function DecideForm({ order }: { order: string }) {
  const [r, run, pending] = useActionState(decideSale, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="order" value={order} />
      <Reason id={`decide-${order}`} label="Why? This is kept in the log." />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="release" disabled={pending}>Release to the seller</Button>
        <Button type="submit" name="decision" value="back" disabled={pending}>Give it back to the buyer</Button>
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

const FORMS: Record<SaleStep, (p: StepProps) => React.ReactNode> = {
  release: ReleaseForm, problem: ProblemForm, settle: SettleButton, decide: DecideForm,
};

export function SaleActions({ order, freezes, steps }: StepProps & { steps: SaleStep[] }) {
  return <div className="grid gap-2">{steps.map((s) => { const Form = FORMS[s]; return <Form key={s} order={order} freezes={freezes} />; })}</div>;
}

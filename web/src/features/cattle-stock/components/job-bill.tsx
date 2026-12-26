import { Card } from "@core/ui/card";
import { longDate } from "@/lib/care-dates";
import { billTotal, dollars } from "../domain/money";
import type { JobBill } from "../domain/types";

// What the job comes to: the price kept on it times the head on it and the runs logged.
export function JobBillCard({ bill, head, runs }: { bill: JobBill; head: number; runs: number }) {
  const lines = [
    bill.per_head_cents != null && { label: `${head} head at ${dollars(bill.per_head_cents)} a head`, cents: head * bill.per_head_cents },
    bill.per_run_cents != null && { label: `${runs} ${runs === 1 ? "run" : "runs"} logged at ${dollars(bill.per_run_cents)} a run`, cents: runs * bill.per_run_cents },
    bill.flat_cents != null && { label: "Flat price", cents: bill.flat_cents },
  ].filter((l): l is { label: string; cents: number } => Boolean(l));
  if (!lines.length) return <Card><p className="text-muted">No price is kept on this job.</p></Card>;
  return (
    <Card>
      <dl className="grid gap-1">
        {lines.map((l) => <div key={l.label} className="flex flex-wrap justify-between gap-2"><dt>{l.label}</dt><dd className="num">{dollars(l.cents)}</dd></div>)}
        <div className="mt-1 flex flex-wrap justify-between gap-2 border-t border-line pt-2 font-bold"><dt>Total</dt><dd className="num">{dollars(billTotal({ ...bill, head, runs }))}</dd></div>
      </dl>
      <p className="mt-2 text-[14.5px] text-muted">{bill.paid_on ? `Paid on ${longDate(bill.paid_on)}.` : "No payment day is written down."} This keeps your price. It doesn&apos;t charge anybody.</p>
    </Card>
  );
}

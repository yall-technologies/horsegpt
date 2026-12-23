import type { Metadata } from "next";
import { EmptyState, EntityChip, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadStatBook } from "../data/load-statbook";
import { CascadeForm } from "./cascade-form";

const CENTS_PER_DOLLAR = 100;
const dollars = (cents: number) => (cents / CENTS_PER_DOLLAR).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export const statBookMetadata: Metadata = { title: "StatBook" };

export async function StatBookPage() {
  const data = await loadStatBook();
  const earned = data.once.kept.reduce((sum, row) => sum + row.moneyCents, 0);
  return (
    <div className="mx-auto grid w-full max-w-[720px] gap-5">
      <PageHeader title="StatBook" sub={data.horse ? data.horseName : undefined} />
      {data.failed ? (
        <ErrorState title="Couldn't load StatBook" body="Some results didn't load. Refresh and try again." />
      ) : null}
      {data.horse ? (
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="Money won" value={dollars(earned)} note={data.badge === "held" ? "Some runs are being checked" : data.badge || undefined} />
          <Stat label="Paid runs" value={String(data.once.kept.length)} note={data.once.dropped > 0 ? `${data.once.dropped} repeats left out` : undefined} />
          <Stat label={`4D since ${data.sim.fromYear}`} value={dollars(data.sim.fourCents)} note="What it would have paid" />
          <Stat label={`5D since ${data.sim.fromYear}`} value={dollars(data.sim.fiveCents)} note="What it would have paid" />
        </dl>
      ) : (
        <EmptyState icon="trophy" title="No horse yet" body="Add a horse to see its money and runs." action={{ label: "Open horses", href: "/horses" }} />
      )}
      {data.bearBlocked ? <p className="text-[15px] text-muted">Two horses share this name, so their records are kept apart.</p> : null}
      {data.producer ? (
        <EntityChip role="Producer" label={data.producer.label} claimed={data.producer.claim_status === "claimed"} claimToken={data.claimToken} />
      ) : null}
      {data.horse ? <CascadeForm horseUuid={data.horse.id} /> : null}
      <ReportBlock targetHref="/statbook" />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="grid content-start gap-0.5 rounded-[16px] bg-card p-4">
      <dt className="text-[14px] text-muted">{label}</dt>
      <dd className="num text-[24px] font-bold tracking-[-.02em]">{value}</dd>
      {note ? <dd className="text-[13px] text-muted">{note}</dd> : null}
    </div>
  );
}

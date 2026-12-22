import type { Metadata } from "next";
import { EmptyState, EntityChip, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadStatBook } from "../data/load-statbook";
import { CascadeForm } from "./cascade-form";

export const statBookMetadata: Metadata = { title: "StatBook" };

export async function StatBookPage() {
  const data = await loadStatBook();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="StatBook" sub="Pocket rules, money once, and unclaimed producer pages." />
      {data.failed ? (
        <ErrorState title="Couldn't load StatBook" body="Live earnings or verification rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        <p className="text-[15px]">Money once kept {data.once.kept.length} row, dropped {data.once.dropped}.</p>
        <p className="text-[15px]">1989 Bear veto: {data.bearBlocked ? "blocked mixed records" : "open"}{data.veto ? ` · ${data.veto}` : ""}.</p>
      </EntityShell>
      {data.producer ? (
        <EntityChip role="Producer" label={data.producer.label} claimed={data.producer.claim_status === "claimed"} claimToken={data.claimToken} />
      ) : (
        <EmptyState title="No producer page yet" body="An Equi-Stat upload opens an unclaimed producer page." />
      )}
      <p className="text-[15px]">{data.simulatorYears}-year 4D/5D simulator from {data.sim.fromYear}: 4D {data.sim.fourCents} cents, 5D {data.sim.fiveCents} cents.</p>
      <p className="text-[15px]">Public match badge: {data.badge}. Verify layer: {data.verify}. Flag {data.flag}. Match {data.registered}.</p>
      <p className="text-[15px]">Name memory {data.barn?.alias ?? "none"} score {data.matchScore}; undo left {data.undone}. Member window open: {data.windowOpen ? "yes" : "no"}.</p>
      <p className="text-[15px]">Coverage {data.coverage?.coverageStatus ?? "none"}; holding {data.held.length}; townless {data.townless ? "yes" : "no"}.</p>
      <p className="text-[15px]">Cross-org kept {data.deduped.runCount}; invariant {data.invariant ? "holds" : "breaks"}. Cascade money once: {data.cascade.moneyOnce ? "yes" : "no"}.</p>
      <p className="text-[15px]">Ridden-by edge: {data.riddenBy ? "open" : "none"}{data.closedCount ? ` · closed history ${data.closedCount}` : ""}.</p>
      {data.horse ? <CascadeForm horseUuid={data.horse.id} /> : null}
      <ReportBlock targetHref="/statbook" />
    </div>
  );
}

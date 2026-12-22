import type { Metadata } from "next";
import { EmptyState, EntityChip, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadOffice } from "../data/load-office";
import { FlyerForm } from "./flyer-form";

export const showOfficeMetadata: Metadata = { title: "ShowOffice" };

export async function ShowOfficePage() {
  const data = await loadOffice();
  const entityUuid = data.show?.event_uuid ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[720px] gap-5">
      <PageHeader title="ShowOffice" sub="Free producer mode: flyer, gate, draw, timer, payouts." />
      {data.failed ? (
        <ErrorState title="Couldn't load ShowOffice" body="Live office tables didn't load. Refresh and try again." />
      ) : null}
      <EntityShell
        entityType={data.show ? "event_show" : "person"}
        entityUuid={entityUuid}
        title={data.flyer.title || "ShowOffice"}
        role="Producer"
        claimed={data.show?.claim_status === "claimed"}
        claimToken={data.claimToken}
      >
        {data.show ? (
          <p className="text-[15px]">{data.flyer.town} · {data.flyer.startsOn} · {data.flyer.classes.join(", ") || "Classes pending"}</p>
        ) : (
          <EmptyState title="No office show yet" body="Import a flyer to open the producer desk." />
        )}
      </EntityShell>
      {data.show ? (
        <EntityChip role="Producer" label={data.flyer.title || data.show.title} claimed={data.show.claim_status === "claimed"} claimToken={data.claimToken} />
      ) : null}
      <p className="text-[15px]">{data.drawGapRuns}-run spaced draw holds gap: {data.drawOk ? "yes" : "no"} · slots {data.drawSlots}</p>
      <p className="text-[15px]">Official scorer winner: {data.winnerId ?? "none yet"}</p>
      <p className="text-[15px]">{data.divisionFour}D payouts posted: {data.payoutCount} totaling {data.payoutCents} cents. 1099-NEC: {data.nec}.</p>
      <FlyerForm />
      <p className="text-[15px]"><a href="/showoffice/gate">Open the gate QR</a></p>
      <ReportBlock targetHref="/showoffice" />
    </div>
  );
}

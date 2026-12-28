import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadGate } from "../data/load-office";

export const gateMetadata: Metadata = { title: "ShowOffice gate" };

export async function GatePage() {
  const data = await loadGate();
  const entityUuid = data.horseUuid ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="Gate QR" sub="Offline check-in reads the Coggins cert edge before the horse runs." />
      {data.failed ? (
        <ErrorState title="Couldn't load Gate QR" body="Live entry rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType={data.horseUuid ? "animal" : "person"} entityUuid={entityUuid} title="Gate horse" role={data.horseUuid ? "Horse" : "Producer"} claimed={Boolean(data.horseUuid)}>
        {data.horseUuid ? (
          <p className="text-[15px]">{data.ready ? "Gate: open. The Coggins is negative and in date." : "Gate: not ready. There is no negative Coggins in date on this horse's newest record. Look at the paper before the horse runs, and ask the owner to add it with its result."}</p>
        ) : (
          <EmptyState title="No horse at the gate" body="A rider entry with a Coggins cert edge opens this gate." />
        )}
      </EntityShell>
      <ReportBlock targetHref="/showoffice/gate" />
    </div>
  );
}

import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadGate } from "../data/load-office";

export const gateMetadata: Metadata = { title: "ShowOffice gate" };

export async function GatePage() {
  const data = await loadGate();
  const entityUuid = data.horseUuid ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="Gate" sub="Check a horse in before it runs" />
      {data.failed ? (
        <ErrorState title="The gate didn't load" body="Check your signal and try again." />
      ) : null}
      <EntityShell entityType={data.horseUuid ? "animal" : "person"} entityUuid={entityUuid} title="Gate horse" role={data.horseUuid ? "Horse" : "Producer"} claimed={Boolean(data.horseUuid)}>
        {data.horseUuid ? (
          <p className="text-[15px]">{data.ready ? "Coggins on file. Good to go." : "No good Coggins on file. Check the papers."}</p>
        ) : (
          <EmptyState title="No horse at the gate" body="When a rider enters, their horse shows here." />
        )}
      </EntityShell>
      <ReportBlock targetHref="/showoffice/gate" />
    </div>
  );
}

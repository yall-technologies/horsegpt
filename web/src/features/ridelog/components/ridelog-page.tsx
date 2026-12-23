import type { Metadata } from "next";
import { EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadRideLog } from "../data/load-ridelog";
import { DrillForm } from "./drill-form";

export const rideLogMetadata: Metadata = { title: "RideLog" };

export async function RideLogPage() {
  const data = await loadRideLog();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RideLog" sub="Training rides and drills for every horse." />
      {data.failed ? (
        <ErrorState title="Couldn't load RideLog" body="Check your signal and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.drills.length ? (
          <p className="text-[15px]">{data.minutes} minutes this week.</p>
        ) : (
          <p className="text-[15px] text-muted">No drills yet.</p>
        )}
        {data.horse ? <DrillForm horseUuid={data.horse.id} /> : null}
      </EntityShell>
      <ReportBlock targetHref="/ride/drills" />
    </div>
  );
}

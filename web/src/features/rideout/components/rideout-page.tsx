import type { Metadata } from "next";
import { EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadRideOut } from "../data/load-rideout";
import { TrailForm } from "./trail-form";

export const rideOutMetadata: Metadata = { title: "RideOut" };
const TENTHS = 10;

export async function RideOutPage() {
  const data = await loadRideOut();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RideOut" sub="Track a trail ride" />
      {data.failed ? (
        <ErrorState title="Couldn't load RideOut" body="Check your signal and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.count > 0 ? (
          <p className="text-[15px]">{data.count} {data.count === 1 ? "ride" : "rides"}, {(data.tenths / TENTHS).toFixed(1)} miles in all.</p>
        ) : (
          <p className="text-[15px] text-muted">No rides saved yet.</p>
        )}
        <TrailForm horseUuid={data.horse?.id ?? ""} />
      </EntityShell>
      <ReportBlock targetHref="/trails" />
    </div>
  );
}

import type { Metadata } from "next";
import { EmptyState, EntityShell, ErrorState, PageHeader, ReportBlock } from "@core/ui";
import { loadRideOut } from "../data/load-rideout";
import { TrailForm } from "./trail-form";

export const rideOutMetadata: Metadata = { title: "RideOut" };
const TENTHS = 10;

export async function RideOutPage() {
  const data = await loadRideOut();
  const entityUuid = data.horse?.id ?? data.me?.userId ?? "";
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RideOut" sub="Trail rides with a simple GPS track." />
      {data.failed ? (
        <ErrorState title="Couldn't load RideOut" body="Live trail ride rows didn't load. Refresh and try again." />
      ) : null}
      <EntityShell entityType={data.horse ? "animal" : "person"} entityUuid={entityUuid} title={data.horseName} role={data.horse ? "Horse" : "Rider"} claimed={Boolean(data.horse)}>
        {data.last ? (
          <p className="text-[15px]">Last ride: {data.tenths / TENTHS} miles.</p>
        ) : (
          <EmptyState title="No trail ride yet" body="Save a GPS track to log miles." />
        )}
        <TrailForm horseUuid={data.horse?.id ?? ""} />
      </EntityShell>
      <ReportBlock targetHref="/trails" />
    </div>
  );
}

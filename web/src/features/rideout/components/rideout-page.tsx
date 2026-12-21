import type { Metadata } from "next";
import { PageHeader, ReportBlock } from "@core/ui";
import { trailMilesTenths } from "../domain/trail-gps";

export const rideOutMetadata: Metadata = { title: "RideOut" };

const TENTHS = 10;

export function RideOutPage() {
  const tenths = trailMilesTenths([
    { lat: 33.9, lng: -96.4 },
    { lat: 33.91, lng: -96.41 },
  ]);
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RideOut" sub="Trail rides with a simple GPS track." />
      <p className="text-[15px]">Last ride: {tenths / TENTHS} miles.</p>
      <ReportBlock targetHref="/trails" />
    </div>
  );
}

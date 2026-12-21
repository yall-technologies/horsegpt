import type { Metadata } from "next";
import { EntityShell, PageHeader, ReportBlock } from "@core/ui";
import { drillsForHorse, weekMinutes } from "../domain/drill-log";

export const rideLogMetadata: Metadata = { title: "RideLog" };

const HORSE = "11111111-1111-4111-8111-111111111111";
const DRILL_MIN = 25;
const CIRCLE_MIN = 15;

export function RideLogPage() {
  const rows = [
    { horseUuid: HORSE, drillLabel: "circles", minutes: CIRCLE_MIN },
    { horseUuid: HORSE, drillLabel: "barrel pattern", minutes: DRILL_MIN },
  ];
  const minutes = weekMinutes(drillsForHorse(rows, HORSE));
  return (
    <div className="mx-auto grid max-w-[560px] gap-5">
      <PageHeader title="RideLog" sub="Training rides and drills for every horse." />
      <EntityShell entityType="animal" entityUuid={HORSE} title="Bear" role="Horse" claimed={false} claimToken="lane2rideclaim">
        <p className="text-[15px]">This week: {minutes} minutes.</p>
      </EntityShell>
      <ReportBlock targetHref="/ride/drills" />
    </div>
  );
}

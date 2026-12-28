import Link from "next/link";
import { Card } from "@core/ui/card";
import { PageHeader } from "@core/ui/page-header";
import type { RideCard } from "../../data/open-ride";
import type { Units } from "../../domain/ride-core";
import { GaitBar } from "../ride/gait-bar";
import { FilmedRunCard } from "./filmed-run-card";
import { MomentProvider } from "./moment";
import { rideNumbers } from "./ride-stats";
import { RouteCard } from "./route-card";
import { Stats } from "./stats";
import { TalkCard } from "./talk-card";

/** Somebody else's ride, opened to me: read only, with no notes and no money. */
export function CardView({ card, dayLabel, units, tz, social, filmed }: { card: RideCard; dayLabel: string; units: Units; tz: string; social: boolean; filmed: boolean }) {
  const pts = card.route?.coordinates ?? [];
  return (
    <MomentProvider>
      <PageHeader title={`${dayLabel}${card.horse_name ? ` on ${card.horse_name}` : ""}`} sub={`Ridden by ${card.rider_name}`} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-4">
          {pts.length > 1 && (
            <RouteCard pts={pts} startedAt={card.started_at} distanceM={card.distance_m} units={units} finish={false}>
              <h2 className="mt-2">Gaits</h2>
              <GaitBar gaits={card.gaits} />
            </RouteCard>
          )}
          <Card className="grid gap-3">
            <h2>Details</h2>
            <Stats stats={rideNumbers(card, units, tz, dayLabel)} />
            {pts.length <= 1 && card.gaits && <><h2 className="mt-2">Gaits</h2><GaitBar gaits={card.gaits} /></>}
          </Card>
        </div>
        {(filmed || social) && (
          <div className="grid content-start gap-4">
            {filmed ? <FilmedRunCard logId={card.id} /> : <TalkCard logId={card.id} myRide={false} hasReplay={pts.length > 1} tz={tz} />}
          </div>
        )}
      </div>
      <p className="mt-6"><Link href="/ride">Back to Riding</Link></p>
    </MomentProvider>
  );
}

import type { AlertView } from "@/lib/outbreak";
import { haversine } from "../../../../lib/travel/gpx.ts";

// Which reports of sick horses are close enough to matter. Pure, unit-tested in tests/unit/horse-health-home.test.mjs.
export type Spot = { lat: number; lng: number };
export type NearAlert = AlertView & { miles: number | null; where: string };
const METERS_IN_MILE = 1609.344;

export function milesTo(from: Spot | null, a: { lat?: number | null; lng?: number | null }): number | null {
  return from && a.lat != null && a.lng != null ? Math.round(haversine(from, { lat: a.lat, lng: a.lng }) / METERS_IN_MILE) : null;
}

/** Nearest first. With no place for the barn or for the report, a report counts when it is in the member's own state. */
export function nearAlerts(alerts: AlertView[], from: Spot | null, state: string | null, within: number): NearAlert[] {
  return alerts.flatMap((a) => {
    const miles = milesTo(from, a);
    if (miles == null ? a.state !== state : miles > within) return [];
    return [{ ...a, miles, where: miles == null ? "In your state" : `About ${miles} mile${miles === 1 ? "" : "s"} from your barn` }];
  }).sort((x, y) => (x.miles ?? Infinity) - (y.miles ?? Infinity) || y.reportedOn.localeCompare(x.reportedOn));
}

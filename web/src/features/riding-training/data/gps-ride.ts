import "server-only";
import { isYmd, todayIn, ymdIn } from "@/lib/care-dates";
import { getHorse } from "@/lib/data/care";
import { getTz } from "@core/config/tz";
import type { Saved } from "@core/data/db";
import { MS_PER_MINUTE } from "@core/config/units";
import { climbOf } from "../domain/climb";
import { bandsFor } from "../domain/gait-bands";
import { rideStats, thinRoute, type Pt, type RideStats } from "../domain/ride-core";
import { rideList } from "./lists";
import { addLog, type NewLog } from "./ride-write";
import { weatherAt } from "./ride-weather";

const TENTHS = 10;
const HUNDREDTHS = 100;
const roundTo = (n: number, parts: number) => Math.round(n * parts) / parts;

export type GpsRide = Pick<NewLog, "animalId" | "kind" | "what" | "howItWent" | "notes" | "clientRef" | "dayType" | "visibility" | "trackId" | "planId" | "routeId" | "accuracyM">
  & { points: Pt[]; breaks?: number[]; activeMs: number; source?: "gps" | "import"; billing?: Partial<Pick<NewLog, "ridingFor" | "rateCents" | "ratePer" | "billable">> };

/** Saves a ride from its points. Distance, speeds, gaits, climb and weather are worked out here, never taken from the phone. */
export async function addGpsRide(r: GpsRide): Promise<{ saved: Saved; stats: RideStats }> {
  const tz = await getTz();
  const today = todayIn(tz);
  const [horse, bands] = await Promise.all([r.animalId ? getHorse(r.animalId) : null, rideList("gait_band")]);
  const stats = rideStats(r.points, r.breaks, bandsFor(horse?.breed, bands.rows));
  const first = r.points[0], last = r.points[r.points.length - 1];
  const onDate = first && first[2] <= Date.now() + MS_PER_MINUTE ? ymdIn(new Date(first[2]), tz) : today;
  const saved = await addLog({
    animalId: r.animalId, kind: r.kind, onDate: isYmd(onDate) ? onDate : today, minutes: Math.max(1, Math.round(r.activeMs / MS_PER_MINUTE)),
    what: r.what, howItWent: r.howItWent, notes: r.notes, source: r.source ?? "gps", clientRef: r.clientRef,
    distanceM: roundTo(stats.distanceM, TENTHS), avgMps: roundTo(stats.avgMps, HUNDREDTHS), maxMps: roundTo(stats.maxMps, HUNDREDTHS),
    accuracyM: r.accuracyM ?? null, gaits: stats.gaits, route: r.points.length ? { type: "LineString", coordinates: thinRoute(r.points) } : null,
    startedAt: first ? new Date(first[2]).toISOString() : null, climbM: climbOf(r.points), weather: await weatherAt(last, today),
    dayType: r.dayType, visibility: r.visibility, trackId: r.trackId, planId: r.planId, routeId: r.routeId, ...r.billing,
  });
  return { saved, stats };
}

"use server";
import { isYmd, todayIn, ymdIn } from "@/lib/care-dates";
import { addLog } from "../data/rides";
import { getUnits } from "../data/units";
import { cleanRoute, distWords, rideStats, type Gaits } from "../domain/ride-core";
import { saveLinks } from "@features/uploads-documents/server";
import { parseLinks } from "@features/uploads-documents";
import { getTz } from "@core/config/tz";
import { NO_SIGNAL, checkHorse, readBilling, refresh, uuidOrNull, type FormResult } from "../data/action-shared";
import { LINKS_CHARS, NOTES_CHARS, RATING_MAX } from "../config/limits";
import { HOURS_PER_DAY, SEC_PER_HOUR } from "../domain/measures";
import { MS_PER_MINUTE, MS_PER_SECOND } from "@core/config/units";

const TENTHS = 10;
const roundTo = (n: number, parts: number) => Math.round(n * parts) / parts;

// ---- GPS ride -----------------------------------------------------------------
export type TrackedRide = {
  clientRef: string; startedAt: number; endedAt: number; activeMs: number; breaks: number[];
  route: { type: "LineString"; coordinates: [number, number, number][] }; accuracyM: number | null;
  horse: string; kind: string; how: string; notes: string;
  links?: string; ridingFor?: string; billable?: boolean; rate?: string; ratePer?: string;
};

/** Saves a finished GPS ride. Distance, speeds and gaits are worked out again here from the points. */
export async function saveTrackedRideAction(t: TrackedRide): Promise<FormResult> {
  try {
    const tz = await getTz();
    if (!t || typeof t !== "object") return { ok: false, message: "That ride didn't come through. Try again." };
    const clientRef = uuidOrNull(String(t.clientRef ?? ""));
    const kind = t.kind === "trail" ? "trail" : "ride";
    // Stats from every point (breaks = where the rider pressed Resume); the saved route is thinned to stay small.
    const route = cleanRoute(t.route);
    const fullRoute = cleanRoute(t.route, Number.MAX_SAFE_INTEGER);
    const breaks = Array.isArray(t.breaks) ? t.breaks.map(Number).filter((n) => Number.isInteger(n) && n > 0) : [];
    const stats = rideStats(fullRoute?.coordinates ?? [], breaks);
    const activeMs = Math.max(0, Math.min(Number(t.activeMs) || 0, HOURS_PER_DAY * SEC_PER_HOUR * MS_PER_SECOND));
    const minutes = Math.max(1, Math.round(activeMs / MS_PER_MINUTE));
    const how = Number(t.how);
    const horse = await checkHorse(String(t.horse ?? ""));
    if (!horse.ok) return horse;
    const started = Number(t.startedAt);
    const onDate = Number.isFinite(started) && started > 0 && started <= Date.now() + MS_PER_MINUTE ? ymdIn(new Date(started), tz) : todayIn(tz);
    const acc = Number(t.accuracyM);
    const gaits: Gaits = stats.gaits;
    const bill = readBilling((k) => (k === "billable" ? (t.billable ? "on" : "") : k === "ridingFor" ? String(t.ridingFor ?? "") : k === "rate" ? String(t.rate ?? "") : String(t.ratePer ?? "")));
    if (!bill.ok) return bill;
    const saved = await addLog({
      animalId: horse.id, kind, onDate: isYmd(onDate) ? onDate : todayIn(tz), minutes, what: kind === "trail" ? "Trail ride (GPS)" : "Ride (GPS)",
      howItWent: how >= 1 && how <= RATING_MAX ? how : null, notes: String(t.notes ?? "").trim().slice(0, NOTES_CHARS) || null, source: "gps",
      distanceM: roundTo(stats.distanceM, TENTHS), avgMps: Math.round(stats.avgMps * 100) / 100, maxMps: Math.round(stats.maxMps * 100) / 100,
      accuracyM: Number.isFinite(acc) && acc >= 0 ? roundTo(acc, TENTHS) : null, gaits, route, clientRef, ...bill.v,
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    await saveLinks("ride", saved.id, parseLinks(String(t.links ?? "").slice(0, LINKS_CHARS)));
    refresh();
    const u = await getUnits();
    return { ok: true, id: saved.id, message: `Ride saved: ${distWords(stats.distanceM, u)} in ${minutes} minutes${horse.name ? ` on ${horse.name}` : ""}.` };
  } catch { return { ok: false, message: NO_SIGNAL }; }
}

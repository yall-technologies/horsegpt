"use server";
import { revalidatePath } from "next/cache";
import { isYmd, todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { importLogs } from "../services/import-logs";
import { getTz } from "@core/config/tz";
import { FormResult, str } from "../domain/connect-actions-shared";
import { FIELD, FILE } from "../config/limits";
import { MINUTES_PER_DAY, ISO_DATE_CHARS, MAX_LATITUDE, MAX_LONGITUDE } from "@core/config/units";

/** A route point is longitude, latitude and an optional height. */
const ROUTE_POINT_PARTS = 3;
const MAX_RIDE_METERS = 500_000;
const MAX_RIDE_SPEED_MPS = 30;

// ---- GPX rides (read in the browser; one ride per call keeps each request small) ----
export async function importGpxRideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const today = todayIn(await getTz());
  let ride: { date?: unknown; minutes?: unknown; distanceM?: unknown; avgSpeedMps?: unknown; name?: unknown; route?: { type?: unknown; coordinates?: unknown } };
  try { ride = JSON.parse(String(f.get("ride") ?? "")); } catch { return { ok: false, message: "That ride couldn't be read. Pick the file again." }; }
  const date = typeof ride.date === "string" && isYmd(ride.date) ? ride.date : str(f, "date", ISO_DATE_CHARS);
  if (!isYmd(date) || date > today) return { ok: false, message: "Pick the date of the ride (today or before)." };
  const coords = ride.route?.coordinates;
  if (ride.route?.type !== "LineString" || !Array.isArray(coords) || coords.length < 2 || coords.length > FILE.routeMaxPoints
    || !coords.every((c) => Array.isArray(c) && c.length >= 2 && c.length <= ROUTE_POINT_PARTS && Math.abs(Number(c[0])) <= MAX_LONGITUDE && Math.abs(Number(c[1])) <= MAX_LATITUDE && (c[2] === null || c[2] === undefined || Number.isFinite(c[2])))) {
    return { ok: false, message: "The route in that file isn't usable. Try exporting it again as GPX." };
  }
  const route = { type: "LineString", coordinates: coords.map((c: number[]) => [Number(c[0]), Number(c[1]), c[2] ?? null]) };
  if (JSON.stringify(route).length > FILE.routeMaxChars) return { ok: false, message: "That route is too big to save." };
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  const animalId = str(f, "horse", FIELD.id) || null;
  if (animalId && !(await listHorses()).rows.some((h) => h.id === animalId)) return { ok: false, message: "That horse isn't on your list." };
  const minutes = num(ride.minutes, MINUTES_PER_DAY);
  const r = await importLogs([{
    animalId, onDate: date, minutes: minutes === null ? null : Math.round(minutes), distanceM: num(ride.distanceM, MAX_RIDE_METERS),
    avgSpeedMps: num(ride.avgSpeedMps, MAX_RIDE_SPEED_MPS), what: (str(f, "what", 200) || (typeof ride.name === "string" ? ride.name.slice(0, 200) : "") || "Imported ride"),
    notes: str(f, "notes", FIELD.longText) || null, route, kind: "trail",
  }]);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/connect/import");
  return { ok: true, id: r.ids[0], message: "Ride saved." };
}

"use server";
import { revalidatePath } from "next/cache";
import { isYmd, todayIn } from "@/lib/care-dates";
import { listHorses } from "@/lib/data/care";
import { importLogs } from "../services/import-logs";
import { getTz } from "@core/config/tz";
import { FormResult, str } from "../domain/connect-actions-shared";

// ---- GPX rides (read in the browser; one ride per call keeps each request small) ----
export async function importGpxRideAction(_: FormResult, f: FormData): Promise<FormResult> {
  const today = todayIn(await getTz());
  let ride: { date?: unknown; minutes?: unknown; distanceM?: unknown; avgSpeedMps?: unknown; name?: unknown; route?: { type?: unknown; coordinates?: unknown } };
  try { ride = JSON.parse(String(f.get("ride") ?? "")); } catch { return { ok: false, message: "That ride couldn't be read. Pick the file again." }; }
  const date = typeof ride.date === "string" && isYmd(ride.date) ? ride.date : str(f, "date", 10);
  if (!isYmd(date) || date > today) return { ok: false, message: "Pick the date of the ride (today or before)." };
  const coords = ride.route?.coordinates;
  if (ride.route?.type !== "LineString" || !Array.isArray(coords) || coords.length < 2 || coords.length > 5000
    || !coords.every((c) => Array.isArray(c) && c.length >= 2 && c.length <= 3 && Math.abs(Number(c[0])) <= 180 && Math.abs(Number(c[1])) <= 90 && (c[2] === null || c[2] === undefined || Number.isFinite(c[2])))) {
    return { ok: false, message: "The route in that file isn't usable. Try exporting it again as GPX." };
  }
  const route = { type: "LineString", coordinates: coords.map((c: number[]) => [Number(c[0]), Number(c[1]), c[2] ?? null]) };
  if (JSON.stringify(route).length > 480_000) return { ok: false, message: "That route is too big to save." };
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  const animalId = str(f, "horse", 40) || null;
  if (animalId && !(await listHorses()).rows.some((h) => h.id === animalId)) return { ok: false, message: "That horse isn't on your list." };
  const minutes = num(ride.minutes, 1440);
  const r = await importLogs([{
    animalId, onDate: date, minutes: minutes === null ? null : Math.round(minutes), distanceM: num(ride.distanceM, 500_000),
    avgSpeedMps: num(ride.avgSpeedMps, 30), what: (str(f, "what", 200) || (typeof ride.name === "string" ? ride.name.slice(0, 200) : "") || "Imported ride"),
    notes: str(f, "notes", 4000) || null, route, kind: "trail",
  }]);
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/connect/import");
  return { ok: true, id: r.ids[0], message: "Ride saved." };
}

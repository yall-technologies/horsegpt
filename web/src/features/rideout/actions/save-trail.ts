"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { trailMilesTenths, type GpsPoint } from "../domain/trail-gps";

export type TrailResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveTrailAction(_: TrailResult | null, form: FormData): Promise<TrailResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const horseRaw = String(form.get("horseUuid") ?? "").trim();
  const horse = horseRaw || null;
  if (horse && (!UUID_RE.test(horse) || horse.toLowerCase() === me.userId.toLowerCase())) {
    return { ok: false, message: "Use a valid horse UUID, not your own account ID." };
  }
  const raw = String(form.get("gpsJson") ?? "[]");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { ok: false, message: "GPS points must be a JSON array." }; }
  if (!Array.isArray(parsed)) return { ok: false, message: "GPS points must be a JSON array." };
  const points = parsed.filter(
    (p): p is GpsPoint => Boolean(p) && typeof p === "object"
      && typeof (p as GpsPoint).lat === "number" && Number.isFinite((p as GpsPoint).lat)
      && typeof (p as GpsPoint).lng === "number" && Number.isFinite((p as GpsPoint).lng),
  );
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_trail_rides").insert({
    rider_id: me.userId, horse_uuid: horse, miles_tenths: trailMilesTenths(points), gps_json: { points }, status: "saved",
  });
  if (error) return { ok: false, message: "The ride didn't save. Try again." };
  revalidatePath("/trails");
  return { ok: true, message: "Trail ride saved." };
}

"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { trailMilesTenths, type GpsPoint } from "../domain/trail-gps";

export type TrailResult = { ok: true; message: string } | { ok: false; message: string };

export async function saveTrailAction(_: TrailResult | null, form: FormData): Promise<TrailResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const horse = String(form.get("horseUuid") ?? "") || null;
  const raw = String(form.get("gpsJson") ?? "[]");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { ok: false, message: "GPS points must be a JSON array." }; }
  if (!Array.isArray(parsed)) return { ok: false, message: "GPS points must be a JSON array." };
  const points = parsed.filter(
    (p): p is GpsPoint => Boolean(p) && typeof p === "object" && typeof (p as GpsPoint).lat === "number" && typeof (p as GpsPoint).lng === "number",
  );
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_trail_rides").insert({
    rider_id: me.userId, horse_uuid: horse, miles_tenths: trailMilesTenths(points), gps_json: { points }, status: "saved",
  });
  if (error) return { ok: false, message: "The ride didn't save. Try again." };
  revalidatePath("/trails");
  return { ok: true, message: "Trail ride saved." };
}

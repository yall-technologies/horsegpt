"use server";
import { revalidatePath } from "next/cache";
import { getMe, supabaseServer } from "@core/supabase/server";
import { listHorses } from "@/lib/data/care";
import { trailMilesTenths, type GpsPoint } from "../domain/trail-gps";

export type TrailResult = { ok: true; message: string } | { ok: false; message: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function saveTrailAction(_: TrailResult | null, form: FormData): Promise<TrailResult> {
  const me = await getMe();
  if (!me) return { ok: false, message: "Sign in first." };
  const horse = String(form.get("horseUuid") ?? "").trim() || null;
  if (horse) {
    if (!UUID_RE.test(horse) || horse.toLowerCase() === me.userId.toLowerCase()) {
      return { ok: false, message: "Pick one of your horses." };
    }
    const horses = await listHorses();
    if (horses.failed || !horses.rows.some((h) => h.id === horse)) {
      return { ok: false, message: "Pick one of your horses." };
    }
  }
  const raw = String(form.get("gpsJson") ?? "[]");
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { ok: false, message: "That ride couldn't be read. Try again." }; }
  if (!Array.isArray(parsed)) return { ok: false, message: "That ride couldn't be read. Try again." };
  const points = parsed.filter(
    (p): p is GpsPoint => Boolean(p) && typeof p === "object" && typeof (p as GpsPoint).lat === "number" && typeof (p as GpsPoint).lng === "number",
  );
  if (points.length < 2) return { ok: false, message: "Start a ride first, then save it." };
  const sb = await supabaseServer();
  const { error } = await sb.from("lane2_trail_rides").insert({
    rider_id: me.userId, horse_uuid: horse, miles_tenths: trailMilesTenths(points), gps_json: { points }, status: "saved",
  });
  if (error) return { ok: false, message: "The ride didn't save. Try again." };
  revalidatePath("/trails");
  return { ok: true, message: "Trail ride saved." };
}

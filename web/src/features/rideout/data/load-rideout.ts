import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { trailMilesTenths, type GpsPoint } from "../domain/trail-gps";

type TrailRow = { id: string; horse_uuid: string | null; miles_tenths: number; gps_json: { points?: GpsPoint[] } };

export async function loadRideOut() {
  const me = await getMe();
  const sb = await supabaseServer();
  const horses = await listHorses();
  const horse = horses.rows[0] ?? null;
  const rides = await loadRows<TrailRow>(
    sb.from("lane2_trail_rides").select("id,horse_uuid,miles_tenths,gps_json").eq("status", "saved").order("id", { ascending: false }).limit(1),
  );
  const last = rides.rows[0] ?? null;
  const points = last?.gps_json?.points ?? [];
  const tenths = last?.miles_tenths || trailMilesTenths(points);
  return { me, horse, horseName: horse ? callName(horse) : "Horse", last, tenths, failed: rides.state === "error" };
}

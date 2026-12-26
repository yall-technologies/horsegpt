import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { num } from "./rides";

export type RideDevice = {
  id: string; kind: "strap" | "tag"; label: string; animal_id: string | null; device_ref: string;
  last_seen_at: string | null; last_lat: number | null; last_lng: number | null;
};
const MOST = 100;

/** My own straps and tags. */
export async function listDevices(): Promise<Loaded<RideDevice>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("ride_devices").select("id,kind,label,animal_id,device_ref,last_seen_at,last_lat,last_lng")
    .eq("user_id", userId).order("created_at").limit(MOST);
  const out = loaded((data ?? []) as RideDevice[], error, "ride devices");
  return { failed: out.failed, rows: out.rows.map((r) => ({ ...r, last_lat: num(r.last_lat), last_lng: num(r.last_lng) })) };
}

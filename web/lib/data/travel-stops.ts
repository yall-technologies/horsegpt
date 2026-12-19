import "server-only";
import { type StopType } from "@/lib/travel/stop-types";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { isId } from "./travel-shared";

// ---- travel stops --------------------------------------------------------------------------------
export type TravelStop = {
  id: string; mine: boolean; name: string; city: string | null; state: string; lat: number | null; lng: number | null;
  phone: string | null; website: string | null; stalls: number | null; hasPaddocks: boolean | null; rigParking: boolean | null;
  hookups: boolean | null; peopleLodging: boolean | null; priceNote: string | null; notes: string | null;
  status: "pending" | "listed" | "hidden"; createdAt: string; stopType: StopType; mapUrl: string | null;
};
export type StopStats = { stays: number; lastOn: string | null; mine: boolean };
type StopRow = {
  id: string; created_by: string; name: string; city: string | null; state: string; lat: number | null; lng: number | null; phone: string | null;
  website: string | null; stalls: number | null; has_paddocks: boolean | null; rig_parking: boolean | null; hookups: boolean | null;
  people_lodging: boolean | null; price_note: string | null; notes: string | null; status: TravelStop["status"]; created_at: string;
  stop_type?: StopType; map_url?: string | null;
};
const OLD_COLS = "id,created_by,name,city,state,lat,lng,phone,website,stalls,has_paddocks,rig_parking,hookups,people_lodging,price_note,notes,status,created_at";
const STOP_COLS = `${OLD_COLS},stop_type,map_url`;

export async function listStops(f: { state?: string; type?: StopType; status?: TravelStop["status"][] } = {}): Promise<Loaded<TravelStop>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const run = (cols: string, withType: boolean) => {
    let q = sb.from("travel_stops").select(cols);
    if (f.state) q = q.eq("state", f.state);
    if (withType && f.type) q = q.eq("stop_type", f.type);
    if (f.status?.length) q = q.in("status", f.status);
    return q.order("state").order("name").limit(500);
  };
  let { data, error } = await run(STOP_COLS, true);
  // Before the stop-types migration is applied, fall back to the old columns (every stop counts as an overnight stay).
  if (error && error.code === "42703") ({ data, error } = await run(OLD_COLS, false));
  const out = loaded((data ?? []) as unknown as StopRow[], error, "listStops");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({
      id: r.id, mine: r.created_by === userId, name: r.name, city: r.city, state: r.state, lat: r.lat, lng: r.lng, phone: r.phone,
      website: r.website, stalls: r.stalls, hasPaddocks: r.has_paddocks, rigParking: r.rig_parking, hookups: r.hookups,
      peopleLodging: r.people_lodging, priceNote: r.price_note, notes: r.notes, status: r.status, createdAt: r.created_at,
      stopType: r.stop_type ?? "overnight", mapUrl: r.map_url ?? null,
    })).filter((r) => !f.type || r.stopType === f.type),
  };
}

export type NewStop = Omit<TravelStop, "id" | "mine" | "status" | "createdAt">;

// "We stayed here": how many members stayed at each stop, the latest date, and whether I did.
export async function stopStats(ids: string[]): Promise<Map<string, StopStats>> {
  const out = new Map<string, StopStats>();
  if (!ids.length) return out;
  const { sb, userId } = await db();
  if (!userId) return out;
  const { data } = await sb.rpc("travel_stop_stats", { p_ids: ids.slice(0, 500) });
  for (const r of (data ?? []) as { stop_id: string; stays: number; last_on: string | null; mine: boolean }[]) out.set(r.stop_id, { stays: r.stays, lastOn: r.last_on, mine: r.mine });
  return out;
}
export async function addStay(stopId: string, on: string, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(stopId)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("travel_stop_stays").upsert({ stop_id: stopId, user_id: userId, stayed_on: on, note }, { onConflict: "stop_id,user_id,stayed_on", ignoreDuplicates: true }); // same stop + day again = already logged (members have no UPDATE grant)
  if (error) return savedError(error, "addStay");
  return { ok: true, id: stopId };
}
export async function addStop(s: NewStop): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("travel_stops").insert({
    created_by: userId, name: s.name, city: s.city, state: s.state, lat: s.lat, lng: s.lng, phone: s.phone, website: s.website,
    stalls: s.stalls, has_paddocks: s.hasPaddocks, rig_parking: s.rigParking, hookups: s.hookups, people_lodging: s.peopleLodging,
    price_note: s.priceNote, notes: s.notes,
    ...(s.stopType !== "overnight" || s.mapUrl ? { stop_type: s.stopType, map_url: s.mapUrl } : {}),
  }).select("id").single();
  if (error && /HG_LIMIT/.test(error.message ?? "")) return { ok: false, error: "You've added 20 stops today, the daily limit. You can add more tomorrow." };
  if (error || !data) return savedError(error, "addStop");
  return { ok: true, id: (data as { id: string }).id };
}

/** Admins list or hide a stop; members can remove their own pending stop. */
export async function setStopStatus(id: string, status: "listed" | "hidden"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("travel_stops").update({ status }).eq("id", id).select("id");
  if (error) return savedError(error, "setStopStatus");
  if (!data?.length) return { ok: false, error: "Only an admin can do that." };
  return { ok: true, id };
}

export async function removeStop(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("travel_stops").delete().eq("id", id).eq("created_by", userId);
  if (error) return savedError(error, "removeStop");
  return { ok: true, id };
}

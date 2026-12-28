import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Pt } from "../domain/ride-core";
import { num } from "./rides";

const MOST_PLACES = 100;
const MOST_RUNS = 200;
const PLACE_COLS = "id,name,kind,lat,lng,radius_m,pattern";

export type Place = { id: string; name: string; kind: string; lat: number; lng: number; radius_m: number; pattern: string | null };
export type Marker = { id: string; place_id: string; seq: number; name: string; lat: number; lng: number; accuracy_m: number | null; samples: number };
export type Run = {
  id: string; log_id: string; place_id: string | null; from_ms: number; to_ms: number; seconds: number;
  path: Pt[]; marks: { name: string; closest_m: number }[]; drill: string | null; confirmed: boolean;
};

export const PLACE_KINDS = [["arena", "Arena"], ["barn", "Barn"], ["trailhead", "Trailhead"]] as const;

export async function listPlaces(): Promise<Loaded<Place>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("ride_places").select(PLACE_COLS).eq("user_id", userId).order("name").limit(MOST_PLACES);
  return loaded((data ?? []) as Place[], error, "listPlaces");
}

export async function getPlace(id: string): Promise<{ place: Place | null; markers: Marker[]; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return { place: null, markers: [], failed: false };
  const [p, m] = await Promise.all([
    sb.from("ride_places").select(PLACE_COLS).eq("id", id).eq("user_id", userId).maybeSingle(),
    sb.from("ride_markers").select("id,place_id,seq,name,lat,lng,accuracy_m,samples").eq("place_id", id).eq("user_id", userId).order("seq"),
  ]);
  const markers = ((m.data ?? []) as Marker[]).map((x) => ({ ...x, accuracy_m: num(x.accuracy_m) }));
  return { place: p.data as Place | null, markers, failed: Boolean(p.error || m.error) };
}

/** My runs and named drills, newest first. placeId: only the runs at that place. */
export async function listRuns(placeId?: string): Promise<Loaded<Run>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("ride_runs").select("id,log_id,place_id,from_ms,to_ms,seconds,path,marks,drill,confirmed").eq("user_id", userId);
  if (placeId) q = q.eq("place_id", placeId);
  const { data, error } = await q.order("from_ms", { ascending: false }).limit(MOST_RUNS);
  const out = loaded((data ?? []) as Run[], error, "listRuns");
  return { rows: out.rows.map((r) => ({ ...r, from_ms: Number(r.from_ms), to_ms: Number(r.to_ms), seconds: Number(r.seconds) })), failed: out.failed };
}

import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Visibility } from "../domain/ride-rules";
import { num } from "./rides";

const MOST = 200;
const COLS = "id,user_id,name,about,line,distance_m,climb_m,visibility,start_lat,start_lng,created_at";

export type SavedRoute = {
  id: string; name: string; about: string | null; line: [number, number, number][]; distance_m: number; climb_m: number | null;
  visibility: Visibility; start_lat: number; start_lng: number; created_at: string; mine: boolean;
};
type Row = Omit<SavedRoute, "line" | "mine"> & { user_id: string; line: { coordinates?: [number, number, number][] } | null };
export type BoardRow = { place: number; rider_name: string; rides: number; best_minutes: number | null; check_it: boolean; me: boolean };

const toRoute = ({ user_id, line, ...r }: Row, me: string): SavedRoute =>
  ({ ...r, mine: user_id === me, line: line?.coordinates ?? [], distance_m: Number(r.distance_m ?? 0), climb_m: num(r.climb_m) });

/** My routes and the ones members share, newest first. */
export async function listSavedRoutes(): Promise<Loaded<SavedRoute>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("ride_routes").select(COLS).order("created_at", { ascending: false }).limit(MOST);
  const out = loaded((data ?? []) as Row[], error, "listSavedRoutes");
  return { rows: out.rows.map((r) => toRoute(r, userId)), failed: out.failed };
}

export async function getSavedRoute(id: string): Promise<{ route: SavedRoute | null; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return { route: null, failed: false };
  const { data, error } = await sb.from("ride_routes").select(COLS).eq("id", id).maybeSingle();
  return { route: data ? toRoute(data as Row, userId) : null, failed: Boolean(error) };
}

export async function routeBoard(id: string): Promise<Loaded<BoardRow>> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("ride_route_board", { p_route: id });
  return loaded((data ?? []) as BoardRow[], error, "ride_route_board");
}

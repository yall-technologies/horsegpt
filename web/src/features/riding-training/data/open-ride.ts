import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Gaits, Route } from "../domain/ride-core";
import { num, type RideWeather } from "./rides";

/** A ride as someone else may see it: no notes, no money. The database decides who gets it. */
export type RideCard = {
  id: string; rider_id: string; rider_name: string; horse_name: string | null; animal_id: string | null; kind: string; day_type: string | null;
  what: string | null; on_date: string; started_at: string | null; minutes: number | null; distance_m: number | null; avg_speed_mps: number | null;
  max_speed_mps: number | null; climb_m: number | null; gaits: Gaits | null; weather: RideWeather | null; how_it_went: number | null;
  route: Route | null; mine: boolean; kudos: number; i_gave: boolean; comments: number;
};
export type FeedRide = Pick<RideCard, "id" | "rider_name" | "horse_name" | "kind" | "day_type" | "on_date" | "minutes" | "distance_m" | "kudos" | "i_gave" | "comments" | "mine">;
const FEED_MOST = 50;

export async function openRideCard(id: string): Promise<{ card: RideCard | null; failed: boolean }> {
  const { sb, userId } = await db();
  if (!userId || !/^[0-9a-f-]{36}$/i.test(id)) return { card: null, failed: false };
  const { data, error } = await sb.rpc("ride_open_card", { p_log: id });
  const out = loaded((data ?? []) as RideCard[], error, "ride_open_card");
  const r = out.rows[0];
  return {
    failed: out.failed,
    card: r ? { ...r, distance_m: num(r.distance_m), avg_speed_mps: num(r.avg_speed_mps), max_speed_mps: num(r.max_speed_mps), climb_m: num(r.climb_m) } : null,
  };
}

export async function rideFeed(following: boolean): Promise<Loaded<FeedRide>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("ride_feed", { p_following: following, p_limit: FEED_MOST });
  const out = loaded((data ?? []) as FeedRide[], error, "ride_feed");
  return { rows: out.rows.map((r) => ({ ...r, distance_m: num(r.distance_m) })), failed: out.failed };
}

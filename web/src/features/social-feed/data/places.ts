import "server-only";
import { ask } from "./call";

export type Spot = { kind: "post" | "event"; id: string; name: string; slug: string | null; lat: number; lng: number; on_day: string; posts: number };
export type Box = { s: number; w: number; n: number; e: number };
export const mapSpots = (b: Box) => ask<Spot>("map_spots", { p_south: b.s, p_west: b.w, p_north: b.n, p_east: b.e });
export const myPlaces = () => ask<Pick<Spot, "kind" | "id" | "name" | "lat" | "lng" | "on_day">>("my_places");

export type NearShow = { id: string; name: string; slug: string; city: string | null; state: string | null; starts_on: string; ends_on: string | null; miles: number | null; friends: number };
export const nearNow = (at: { lat: number; lng: number } | null) => ask<NearShow>("near_now", { p_lat: at?.lat ?? null, p_lng: at?.lng ?? null });

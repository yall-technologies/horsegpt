import "server-only";
import type { Loaded, Saved } from "@core/data/db";
import { readRows, save } from "./call";

// The parts of a trip this app added to horsegpt.trips. The first parts (title, days, horses, checklist) are read in lib/data/travel.ts.
export type TripPlan = {
  purpose: string | null; transport: string; leaveTime: string | null; truckId: string | null; fromPlace: string | null; fromLat: number | null; fromLng: number | null;
  toLat: number | null; toLng: number | null; miles: number | null; fuelMpg: number | null; fuelPriceCents: number | null; roadStatus: string; eventId: string | null; barnId: string | null;
};
type Row = { purpose: string | null; transport: string; leave_time: string | null; truck_id: string | null; from_place: string | null; from_lat: number | null; from_lng: number | null; to_lat: number | null; to_lng: number | null; miles: number | null; fuel_mpg: number | null; fuel_price_cents: number | null; road_status: string; event_ref: string | null; barn_id: string | null };
const COLS = "purpose,transport,leave_time,truck_id,from_place,from_lat,from_lng,to_lat,to_lng,miles,fuel_mpg,fuel_price_cents,road_status,event_ref,barn_id";

export async function getTripPlan(id: string): Promise<TripPlan | null> {
  const r = await readRows<Row>("getTripPlan", (sb) => sb.from("trips").select(COLS).eq("id", id).maybeSingle());
  const x = r.rows[0];
  return x ? { purpose: x.purpose, transport: x.transport, leaveTime: x.leave_time?.slice(0, "00:00".length) ?? null, truckId: x.truck_id, fromPlace: x.from_place, fromLat: x.from_lat, fromLng: x.from_lng,
    toLat: x.to_lat, toLng: x.to_lng, miles: x.miles, fuelMpg: x.fuel_mpg === null ? null : Number(x.fuel_mpg), fuelPriceCents: x.fuel_price_cents, roadStatus: x.road_status, eventId: x.event_ref, barnId: x.barn_id } : null;
}

/** Column names and values, checked by the action that calls this. Row security decides whether the trip is theirs. */
export const updateTrip = (id: string, change: Record<string, unknown>): Promise<Saved> => save("updateTrip", (sb) => sb.from("trips").update(change).eq("id", id).select("id"));

export type SharedTripRow = { trip_id: string; title: string; leave_on: string; return_on: string | null; destination: string | null; owner_name: string; role: string; status: "invited" | "accepted"; road_status: string };
export const tripsSharedWithMe = (): Promise<Loaded<SharedTripRow>> => readRows("tripsSharedWithMe", (sb) => sb.rpc("trips_shared_with_me"));

export type SharedHorse = { id: string; name: string; owner_name: string | null; feed_notes: string | null; care_notes: string | null; pickup_place: string | null; pickup_on: string | null; pickup_time: string | null; dropoff_place: string | null; dropoff_on: string | null; dropoff_time: string | null; stall: string | null; status: string };
export type SharedStop = { id: string; name: string; place: string | null; lat: number | null; lng: number | null; reason: string; arrive_on: string | null; arrive_time: string | null; nights: number | null; reached_at: string | null; phone: string | null; confirmation: string | null; notes: string | null };
export type SharedTrip = {
  id: string; title: string; leave_on: string; leave_time: string | null; return_on: string | null; from_state: string | null; to_states: string[]; destination: string | null; road_status: string; purpose: string | null;
  owner_id: string; owner_name: string; role: string; status: "invited" | "accepted"; person_id: string; share_until: string | null; hand: boolean; barn_trip: boolean;
  notes?: string | null; from_place?: string | null; rig?: string | null; people?: { name: string; role: string }[]; horses?: SharedHorse[]; other_horses?: { id: string; name: string }[]; stops?: SharedStop[];
};
/** A trip somebody shared with the signed-in member, cut down by the database to what their part in it lets them see. */
export async function sharedTrip(id: string): Promise<SharedTrip | null> {
  const r = await readRows<SharedTrip>("sharedTrip", (sb) => sb.rpc("trip_shared", { p_trip: id }));
  return r.rows[0] ?? null;
}

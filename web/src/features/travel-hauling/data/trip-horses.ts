import "server-only";
import { readRows, save } from "./call";

export type TripHorse = {
  id: string; animal_id: string | null; horse_name: string; owner_name: string | null; owner_user: string | null; feed_notes: string | null; care_notes: string | null; pickup_place: string | null; pickup_on: string | null;
  pickup_time: string | null; dropoff_place: string | null; dropoff_on: string | null; dropoff_time: string | null; stall: string | null; status: "listed" | "loaded" | "delivered"; request_id: string | null;
};
export type TripHorseEdit = Omit<TripHorse, "id" | "owner_user" | "status" | "request_id">;
const COLS = "id,animal_id,horse_name,owner_name,owner_user,feed_notes,care_notes,pickup_place,pickup_on,pickup_time,dropoff_place,dropoff_on,dropoff_time,stall,status,request_id";

export const tripHorses = (trip: string) => readRows<TripHorse>("tripHorses", (sb) => sb.from("trip_horses").select(COLS).eq("trip_id", trip).order("created_at"));
export const addTripHorse = (trip: string, h: TripHorseEdit) => save("addTripHorse", (sb) => sb.from("trip_horses").insert({ trip_id: trip, ...h }).select("id"));
export function editTripHorse(id: string, h: TripHorseEdit) {
  const { animal_id: _keep, ...rest } = h; // which horse a line is about never changes
  void _keep;
  return save("editTripHorse", (sb) => sb.from("trip_horses").update(rest).eq("id", id).select("id"));
}
export const dropTripHorse = (id: string) => save("dropTripHorse", (sb) => sb.from("trip_horses").delete().eq("id", id).select("id"));
export const markTripHorse = (id: string, status: string) => save("markTripHorse", (sb) => sb.rpc("trip_horse_mark", { p_id: id, p_status: status }));
/** A horse picked for the trip that has no line yet: the database makes the line and marks it. */
export const markOwnHorse = (trip: string, animal: string, status: string) =>
  save("markOwnHorse", (sb) => sb.rpc("trip_own_horse_mark", { p_trip: trip, p_animal: animal, p_status: status }));

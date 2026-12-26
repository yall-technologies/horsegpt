import "server-only";
import { readRows, save } from "./call";

export type TripPerson = { id: string; user_id: string | null; name: string; role: string; status: "listed" | "invited" | "accepted" | "declined"; share_until: string | null };
export const tripPeople = (trip: string) => readRows<TripPerson>("tripPeople", (sb) => sb.rpc("trip_people_list", { p_trip: trip }));
export const addPerson = (trip: string, who: { userId: string | null; name: string | null; role: string; until: string | null }) =>
  save("addPerson", (sb) => sb.rpc("trip_person_add", { p_trip: trip, p_user: who.userId, p_name: who.name, p_role: who.role, p_until: who.until }));
export const answerTrip = (trip: string, yes: boolean) => save("answerTrip", (sb) => sb.rpc("trip_person_answer", { p_trip: trip, p_yes: yes }));
export const dropPerson = (id: string) => save("dropPerson", (sb) => sb.rpc("trip_person_drop", { p_id: id }));

export type TripUpdate = { id: string; kind: string; body: string | null; lat: number | null; lng: number | null; by_name: string | null; mine: boolean; created_at: string };
export const tripUpdates = (trip: string) => readRows<TripUpdate>("tripUpdates", (sb) => sb.rpc("trip_updates_list", { p_trip: trip }));
export const addUpdate = (trip: string, u: { kind: string; body: string | null; lat: number | null; lng: number | null }) =>
  save("addUpdate", (sb) => sb.rpc("trip_update_add", { p_trip: trip, p_kind: u.kind, p_body: u.body, p_lat: u.lat, p_lng: u.lng }));

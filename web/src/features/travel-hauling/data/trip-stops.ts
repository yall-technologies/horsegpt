import "server-only";
import { readRows, save } from "./call";

export type TripStop = {
  id: string; stop_id: string | null; name: string; place: string | null; lat: number | null; lng: number | null; reason: string; arrive_on: string | null; arrive_time: string | null; nights: number | null;
  booked: boolean; confirmation: string | null; phone: string | null; notes: string | null; sort: number; reached_at: string | null;
};
export type TripStopEdit = Omit<TripStop, "id" | "stop_id" | "sort" | "reached_at">;
const COLS = "id,stop_id,name,place,lat,lng,reason,arrive_on,arrive_time,nights,booked,confirmation,phone,notes,sort,reached_at";

export const tripStops = (trip: string) => readRows<TripStop>("tripStops", (sb) => sb.from("trip_stops").select(COLS).eq("trip_id", trip).order("sort").order("created_at"));
export async function addTripStop(trip: string, s: TripStopEdit & { stop_id: string | null }) {
  const last = (await tripStops(trip)).rows.at(-1)?.sort ?? 0;
  return save("addTripStop", (sb) => sb.from("trip_stops").insert({ trip_id: trip, ...s, sort: last + 1 }).select("id"));
}
export const editTripStop = (id: string, s: TripStopEdit) => save("editTripStop", (sb) => sb.from("trip_stops").update(s).eq("id", id).select("id"));
export const dropTripStop = (id: string) => save("dropTripStop", (sb) => sb.from("trip_stops").delete().eq("id", id).select("id"));
export const reachTripStop = (id: string, yes: boolean) => save("reachTripStop", (sb) => sb.rpc("trip_stop_reached", { p_id: id, p_yes: yes }));

/** Moves a stop one place up or down by numbering the whole list again. */
export async function moveTripStop(trip: string, id: string, by: 1 | -1) {
  const list = (await tripStops(trip)).rows.map((s) => s.id);
  const from = list.indexOf(id), to = from + by;
  if (from < 0 || to < 0 || to >= list.length) return { ok: true as const, id };
  list.splice(to, 0, ...list.splice(from, 1));
  for (const [i, sid] of list.entries()) {
    const r = await save("moveTripStop", (sb) => sb.from("trip_stops").update({ sort: i + 1 }).eq("id", sid).select("id"));
    if (!r.ok) return r;
  }
  return { ok: true as const, id };
}

import "server-only";
import { isState } from "@/lib/travel/states";
import { readRows } from "../data/call";
import { isUuid } from "../domain/form";

export type TripEvent = { id: string; title: string; startsOn: string; endsOn: string | null; state: string | null; destination: string };
type Row = { id: string; name: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null };

/** The parts of an event a trip to it starts from. null when the id is not one the member can see. */
export async function eventForTrip(id: string): Promise<TripEvent | null> {
  if (!isUuid(id)) return null;
  const r = await readRows<Row>("eventForTrip", (sb) => sb.from("events").select("id,name,starts_on,ends_on,venue,city,state").eq("id", id).maybeSingle());
  const e = r.rows[0];
  return e ? { id: e.id, title: e.name, startsOn: e.starts_on, endsOn: e.ends_on, state: isState(e.state) ? e.state : null, destination: [e.venue, e.city].filter(Boolean).join(", ") } : null;
}

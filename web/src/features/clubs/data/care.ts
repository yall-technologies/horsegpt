import "server-only";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";

export type Health = { rider_id: string; allergies: string | null; medicines: string | null; conditions: string | null; doctor: string | null; call_first: string; call_next: string | null; care_ok: boolean; updated_at: string };
export type Pickup = { id: string; rider_id: string; name: string; relation: string | null; phone: string | null };

/** Health forms and pick-up people, only what the database hands this viewer. */
export async function careFor(riderIds: string[]) {
  const { sb } = await db();
  const [health, pickups] = await Promise.all([
    loadRows<Health>(sb.from("club_health").select("rider_id,allergies,medicines,conditions,doctor,call_first,call_next,care_ok,updated_at").in("rider_id", riderIds)),
    loadRows<Pickup>(sb.from("club_pickups").select("id,rider_id,name,relation,phone").in("rider_id", riderIds).order("name")),
  ]);
  return { health, pickups };
}

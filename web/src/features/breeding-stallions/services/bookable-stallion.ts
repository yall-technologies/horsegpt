import "server-only";
import { loadRows } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";

type Row = { station_name: string | null; fee_cents: number | null; animals: { id: string; name: string } | null };

/** A member's stallion that is taking bookings, by his id. Null when he isn't, or when I can't see him. */
export async function bookableStallion(animalId: string) {
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("stallion_details").select("station_name,fee_cents,animals!inner(id,name)").eq("animal_id", animalId).eq("accepting_bookings", true).limit(1));
  const row = r.rows[0];
  return row?.animals ? { id: row.animals.id, name: row.animals.name, station: row.station_name, feeCents: row.fee_cents } : null;
}

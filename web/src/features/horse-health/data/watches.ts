import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type Watch = { id: string; animalId: string; alertId: string | null; reason: string | null; startsOn: string; endsOn: string; checksADay: number };
type Row = { id: string; animal_id: string; alert_id: string | null; reason: string | null; starts_on: string; ends_on: string; checks_a_day: number };

/** Horses being watched after they may have been near a sick one. */
export async function openWatches() {
  const sb = await supabaseServer();
  const read = await loadRows<Row>(sb.from("health_watches").select("id,animal_id,alert_id,reason,starts_on,ends_on,checks_a_day").is("ended_at", null).order("ends_on"));
  return { state: read.state, rows: read.rows.map((w): Watch => ({ id: w.id, animalId: w.animal_id, alertId: w.alert_id, reason: w.reason, startsOn: w.starts_on, endsOn: w.ends_on, checksADay: w.checks_a_day })) };
}

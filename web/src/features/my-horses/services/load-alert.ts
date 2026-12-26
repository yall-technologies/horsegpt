import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { HorseAlert } from "../domain/alert";

/** The open missing or stolen alert on one horse, if there is one. */
export async function loadAlert(animalId: string): Promise<HorseAlert | null> {
  const sb = await supabaseServer();
  return (await loadRows<HorseAlert>(sb.from("horse_alerts").select("kind,seen_on,place,details").eq("animal_id", animalId).is("found_at", null))).rows[0] ?? null;
}

import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { NO_LIFE, type Life } from "../domain/life-words";

type Row = Life & { animal_id: string };

/** Active, retired or died, with the story text, for each horse I may see. A horse with nothing saved is active. */
export async function loadLives(animalIds: string[]): Promise<Map<string, Life>> {
  if (!animalIds.length) return new Map();
  const sb = await supabaseServer();
  const r = await loadRows<Row>(sb.from("horse_life").select("animal_id,status,since,about,tribute").in("animal_id", animalIds));
  return new Map(animalIds.map((id) => { const x = r.rows.find((l) => l.animal_id === id); return [id, x ? { status: x.status, since: x.since, about: x.about, tribute: x.tribute } : NO_LIFE]; }));
}

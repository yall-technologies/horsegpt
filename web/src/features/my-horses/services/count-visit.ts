import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** One more visit to a horse's page. The database skips the horse's own people and keeps no names. A miss never stops the page. */
export async function countVisit(animalId: string): Promise<void> {
  await (await supabaseServer()).rpc("horse_viewed", { p_animal: animalId });
}

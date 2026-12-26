import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { HorseNumber } from "@features/my-horses";
import { loadRows } from "@core/data/safe";

/** A horse's numbers. The database gives editors all of them and everyone else only the registration. */
export async function loadNumbers(animalId: string) {
  const sb = await supabaseServer();
  return loadRows<HorseNumber>(sb.rpc("animal_identifiers", { p_animal: animalId }));
}

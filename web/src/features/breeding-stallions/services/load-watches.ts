import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Watch } from "../domain/watches-types";

/** The mares whose watch I run (level 2) or am on (level 1), an open alarm first. */
export async function loadWatches(breedingId?: string): Promise<Loaded<Watch>> {
  const sb = await supabaseServer();
  return loadRows<Watch>(sb.rpc("my_foal_watches", { p_breeding: breedingId ?? null }));
}

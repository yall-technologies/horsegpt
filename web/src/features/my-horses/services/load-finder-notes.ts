import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import type { SavedNote } from "../domain/finder-note";

/** Notes left by people who scanned the tag, newest first. Opening them marks them read. */
export async function loadFinderNotes(animalId: string) {
  return loadRows<SavedNote>((await supabaseServer()).rpc("horse_tag_inbox", { p_animal: animalId }));
}

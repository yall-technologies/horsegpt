import "server-only";
import { loadRows } from "@core/data/safe";
import { liveNumbers } from "@core/policy/live";
import { supabaseServer } from "@core/supabase/server";
import { registryRows } from "@/lib/registry-read";

// Close spellings for a search that found nothing. The searches themselves don't change: they run again with the corrected words.
// A database function that isn't there yet, or an error, gives no suggestion, and the screen says "nothing found" as before.
export type SpellingKind = "horse" | "page" | "event" | "listing";
const PERCENT = 100;
const words = (rows: unknown[]) => rows.filter((r): r is string => typeof r === "string" && r !== "");

/** From horses, pages, events and ads this member may open (row security decides). */
export async function memberSpelling(q: string, kinds: SpellingKind[] | null = null): Promise<string[]> {
  const sb = await supabaseServer();
  return words((await loadRows<string>(sb.rpc("search_spelling", { p_q: q, p_kinds: kinds }))).rows);
}

/** From every horse and person in the published records. */
export async function recordSpelling(q: string): Promise<string[]> {
  try {
    const { search_spelling_closeness: percent } = await liveNumbers(["search_spelling_closeness"]);
    return words((await registryRows<string>("horsegpt_spelling", { p_q: q, p_min: percent / PERCENT })).rows);
  } catch {
    return [];
  }
}

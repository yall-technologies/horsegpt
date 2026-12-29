import "server-only";
import { supabaseService } from "@core/supabase/service";
import { recordFacts } from "./record-facts";
import type { DbFact } from "../domain/wiki-db-core";

// Saves facts the chat read from HorseGPT's own results database into the horse wiki (horsegpt.known_facts,
// created_via 'producer', trust 3 or 4, linked to our results page and the results' source page).
// Runs after the answer is sent; never throws, never slows the answer.
const BARE_40 = 40;
const BARE_1000 = 1000;
export async function saveDbFacts(facts: DbFact[]): Promise<{ saved: number }> {
  const sb = supabaseService();
  if (!sb || !facts.length) return { saved: 0 };
  try {
    return { saved: await recordFacts(sb, facts.slice(0, BARE_40).map((f) => ({
      subject_kind: f.kind, subject_ref: f.subject, field: f.field, value: f.value, as_of: f.as_of,
      source_url: f.url && /^https?:\/\/[^ ]+$/.test(f.url) && f.url.length <= BARE_1000 ? f.url : null, quote: f.quote,
      trust_level: f.trust, refresh_class: f.cls, app_path: f.path.slice(0, 400),
    })), true) };
  } catch (e) {
    console.error("horse wiki save db facts", (e as Error).message.slice(0, 200));
    return { saved: 0 };
  }
}

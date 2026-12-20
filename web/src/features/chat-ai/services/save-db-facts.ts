import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { DbFact } from "../domain/wiki-db-core";

// Saves facts the chat read from HorseGPT's own results database into the horse wiki (horsegpt.known_facts,
// created_via 'producer', trust 3 or 4, linked to our results page and the results' source page).
// Runs after the answer is sent; never throws, never slows the answer.
const BARE_40 = 40;
const BARE_1000 = 1000;
export async function saveDbFacts(facts: DbFact[]): Promise<{ saved: number }> {
  const sb = supabaseService();
  if (!sb || !facts.length) return { saved: 0 };
  let saved = 0;
  for (const f of facts.slice(0, BARE_40)) {
    try {
      const { error } = await sb.rpc("svc_fact_record_db", {
        p_subject_kind: f.kind, p_subject_ref: f.subject, p_field: f.field, p_value: f.value, p_unit: null, p_as_of: f.as_of,
        p_source_url: f.url && /^https?:\/\/[^ ]+$/.test(f.url) && f.url.length <= BARE_1000 ? f.url : null, p_quote: f.quote,
        p_trust_level: f.trust, p_refresh_class: f.cls, p_app_path: f.path.slice(0, 400), p_source_title: null,
      });
      if (error) console.error("horse wiki save db fact", error.message);
      else saved++;
    } catch (e) {
      console.error("horse wiki save db fact", (e as Error).message.slice(0, 200));
    }
  }
  return { saved };
}

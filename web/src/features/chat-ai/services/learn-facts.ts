import "server-only";
import { supabaseService } from "@core/supabase/service";
import { extractJson, type UsageCtx, type WebHit } from "@core/ai";
import { parseJsonObject } from "@core/ai/parse-json";
import { cleanFacts, trustFor, FACT_CLASSES, SUBJECT_KINDS, type RawFact } from "../domain/fact-terms";

// HorseGPT's horse wiki (Kinnon 2026-12-16: "they need to be saved and add in so that we get smarter and smarter
// like our own horse wiki"). After every web search the chat runs, single facts are pulled out of the pages read
// (who won, time, money, sire, date) and saved in horsegpt.known_facts with the page, a short quote and the date
// the fact was true. The chat checks these saved facts before it searches the web again. A fact goes stale by its
// kind (horsegpt.refresh_rules: final results never, standings 7 days, news 1 day, rules 30 days). A different
// value for the same thing is kept beside the old one, never written over; the value more pages agree on wins.

const EXTRACT_SYSTEM = `You pull facts out of web search results for a horse-world encyclopedia.
Only facts the page text states plainly: winners, champions, placings, times, scores, money won, sires and dams, dates, places, rules, prices, health guidance.
Never guess, never use outside knowledge, never combine two pages into one fact. Copy the page link exactly.
kind: final_result for a finished event's result, standings for season leaders that still change, news for news, pedigree for sire/dam/breeding, rulebook for rules, upcoming_event for events not held yet, reference for how-to/health/history, other otherwise.
Return at most 40 facts, the most useful first. If nothing fits, return {"facts": []}.
Reply with ONLY one JSON object, no other words, in this shape:
{"facts": [{"subject_kind": "${SUBJECT_KINDS.join(" | ")}",
  "subject": "full name with the year for events, e.g. 2026 Kentucky Derby, Dash Ta Fame, Kassie Mowry",
  "field": "snake_case, e.g. winner, world_champion, average_winner, earnings, time, sire, dam, trainer, jockey, foaled, location, dates, rule",
  "value": "the value as written", "unit": "unit or null", "as_of": "YYYY-MM-DD the fact was true or published, or null",
  "url": "the exact page link it came from, copied from the list", "quote": "up to 25 words copied from that page",
  "kind": "${FACT_CLASSES.join(" | ")}"}]}`;


// Pulls facts from the pages one search read and saves them. Runs after the answer; never throws.
export async function learnFacts(question: string, hits: WebHit[], sourceIds: Map<string, string>, usage?: UsageCtx) {
  const sb = supabaseService();
  if (!sb || hits.length === 0 || sourceIds.size === 0) return { saved: 0 };
  const pages = hits.filter((h) => sourceIds.has(h.url)).slice(0, 12);
  const prompt = `Question asked: ${question}\n\nPages read:\n` +
    pages.map((h, i) => `[${i + 1}] ${h.title}\nLink: ${h.url}\n${h.date ? `Date: ${h.date}\n` : ""}${h.text.slice(0, 1800)}`).join("\n\n");
  try {
    const { output } = await extractJson({
      system: EXTRACT_SYSTEM, prompt, usage,
      parse: (t) => { const o = parseJsonObject(t); return o && Array.isArray(o.facts) ? o : null; },
    });
    const facts = cleanFacts(((output as { facts: RawFact[] }).facts ?? []), pages.map((p) => p.url));
    let saved = 0;
    for (const f of facts) {
      const { error } = await sb.rpc("svc_fact_record", {
        p_subject_kind: f.subject_kind, p_subject_ref: f.subject, p_field: f.field, p_value: f.value, p_unit: f.unit,
        p_as_of: f.as_of, p_source_id: sourceIds.get(f.url), p_quote: f.quote, p_trust_level: trustFor(f.url),
        p_refresh_class: f.kind, p_created_via: "research",
      });
      if (error) console.error("horse wiki save fact", error.message);
      else saved++;
    }
    return { saved };
  } catch (e) {
    console.error("horse wiki", (e as Error).message.slice(0, 300));
    return { saved: 0 };
  }
}

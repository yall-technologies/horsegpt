import "server-only";
import { z } from "zod";
import { supabaseService } from "@/lib/supabase/service";
import { extractStructured } from "@/lib/ai";
import type { WebHit } from "@/lib/web-search";
import { cleanFacts, scoreFact, searchTerms, trustFor, FACT_CLASSES, SUBJECT_KINDS, type RawFact } from "@/lib/fact-terms";

// HorseGPT's horse wiki (Kinnon 2026-12-16: "they need to be saved and add in so that we get smarter and smarter
// like our own horse wiki"). After every web search the chat runs, single facts are pulled out of the pages read
// (who won, time, money, sire, date) and saved in horsegpt.known_facts with the page, a short quote and the date
// the fact was true. The chat checks these saved facts before it searches the web again. A fact goes stale by its
// kind (horsegpt.refresh_rules: final results never, standings 7 days, news 1 day, rules 30 days). A different
// value for the same thing is kept beside the old one, never written over; the value more pages agree on wins.

const FactSchema = z.object({
  facts: z.array(z.object({
    subject_kind: z.enum(SUBJECT_KINDS),
    subject: z.string().describe("Full name of what the fact is about, with the year for events, e.g. '2026 Wrangler NFR barrel racing', 'Dash Ta Fame', 'Kassie Mowry'"),
    field: z.string().describe("snake_case, e.g. world_champion, average_winner, earnings, time, sire, dam, foaled, location, dates, rule"),
    value: z.string(),
    unit: z.string().nullable().optional(),
    as_of: z.string().nullable().optional().describe("YYYY-MM-DD the fact was true or published, if the page says"),
    url: z.string().describe("The exact page link the fact came from, copied from the list"),
    quote: z.string().nullable().optional().describe("Up to 25 words copied from that page"),
    kind: z.enum(FACT_CLASSES),
  })).max(40),
});

const EXTRACT_SYSTEM = `You pull facts out of web search results for a horse-world encyclopedia.
Only facts the page text states plainly: winners, champions, placings, times, scores, money won, sires and dams, dates, places, rules, prices, health guidance.
Never guess, never use outside knowledge, never combine two pages into one fact. Copy the page link exactly.
kind: final_result for a finished event's result, standings for season leaders that still change, news for news, pedigree for sire/dam/breeding, rulebook for rules, upcoming_event for events not held yet, reference for how-to/health/history, other otherwise.
Return at most 40 facts, the most useful first. If nothing fits, return an empty list.`;

// Pulls facts from the pages one search read and saves them. Runs after the answer; never throws.
export async function learnFacts(question: string, hits: WebHit[], sourceIds: Map<string, string>) {
  const sb = supabaseService();
  if (!sb || hits.length === 0 || sourceIds.size === 0) return { saved: 0 };
  const pages = hits.filter((h) => sourceIds.has(h.url)).slice(0, 12);
  const prompt = `Question asked: ${question}\n\nPages read:\n` +
    pages.map((h, i) => `[${i + 1}] ${h.title}\nLink: ${h.url}\n${h.date ? `Date: ${h.date}\n` : ""}${h.text.slice(0, 1800)}`).join("\n\n");
  try {
    const { output } = await extractStructured<z.infer<typeof FactSchema>>({ system: EXTRACT_SYSTEM, prompt, schema: FactSchema });
    const facts = cleanFacts((output?.facts ?? []) as RawFact[], pages.map((p) => p.url));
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

type FactRow = {
  id: string; subject_kind: string; subject_ref: string; field: string; value: string; unit: string | null; as_of: string | null;
  trust_level: number; status: string; sources_count: number; refresh_after: string | null; last_confirmed_at: string;
  web_sources: { url_canonical: string; title: string | null } | null;
};

export type SavedFact = {
  subject: string; field: string; value: string; unit: string | null; as_of: string | null; fresh: boolean;
  sources_count: number; trust: number; status: string; other_values: string[]; url: string | null; title: string | null; checked: string;
};

// Saved facts that match the words. For each subject + field, the value with the best trust and most pages wins;
// other values found for the same thing come back as other_values, so the answer can say sources disagree.
export async function findFacts(text: string, limit = 25): Promise<SavedFact[] | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const terms = searchTerms(text);
  if (!terms.length) return [];
  const or = terms.flatMap((t) => [`subject_ref.ilike.%${t}%`, `value.ilike.%${t}%`]).join(",");
  const { data, error } = await sb.from("known_facts")
    .select("id,subject_kind,subject_ref,field,value,unit,as_of,trust_level,status,sources_count,refresh_after,last_confirmed_at,web_sources(url_canonical,title)")
    .neq("status", "retired").or(or).order("last_confirmed_at", { ascending: false }).limit(400);
  if (error) { console.error("horse wiki read", error.message); return null; }
  const rows = (data ?? []) as unknown as FactRow[];
  const need = terms.length <= 2 ? 1 : 0.5;
  const groups = new Map<string, { score: number; rows: FactRow[] }>();
  for (const r of rows) {
    const score = scoreFact(terms, r);
    if (score < need) continue;
    const key = `${r.subject_kind}|${r.subject_ref.toLowerCase()}|${r.field}`;
    const g = groups.get(key) ?? { score, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  const now = Date.now();
  return [...groups.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ rows: rs }) => {
      rs.sort((a, b) => b.trust_level - a.trust_level || b.sources_count - a.sources_count || b.last_confirmed_at.localeCompare(a.last_confirmed_at));
      const best = rs[0];
      const others = [...new Set(rs.slice(1).map((r) => r.value).filter((v) => v.toLowerCase() !== best.value.toLowerCase()))];
      return {
        subject: best.subject_ref, field: best.field, value: best.value, unit: best.unit, as_of: best.as_of,
        fresh: !best.refresh_after || Date.parse(best.refresh_after) > now,
        sources_count: best.sources_count, trust: best.trust_level, status: best.status, other_values: others.slice(0, 3),
        url: best.web_sources?.url_canonical ?? null, title: best.web_sources?.title ?? null, checked: best.last_confirmed_at.slice(0, 10),
      };
    });
}

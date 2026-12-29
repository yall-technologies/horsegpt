import "server-only";
import { supabaseService } from "@core/supabase/service";
import { scoreFact, searchTerms } from "../domain/fact-terms";
import { saidNames } from "../domain/said-names";

const BARE_3 = 3;
const BARE_10 = 10;
const BARE_0_5 = 0.5;
const FACTS_READ = 400;
type FactRow = {
  id: string; subject_kind: string; subject_ref: string; field: string; value: string; unit: string | null; as_of: string | null;
  trust_level: number; status: string; sources_count: number; refresh_after: string | null; last_confirmed_at: string;
  source_id: string | null; app_path: string | null;
};


export type SavedFact = {
  subject: string; field: string; value: string; unit: string | null; as_of: string | null; fresh: boolean;
  sources_count: number; trust: number; status: string; other_values: string[]; url: string | null; title: string | null; checked: string; app_path: string | null;
  named: boolean; // the text says the whole name this fact is about
  match: number; // share of the question's words this fact matches (1 = all)
};


// Saved facts that match the words. For each subject + field, the value with the best trust and most pages wins;
// other values found for the same thing come back as other_values, so the answer can say sources disagree.
export const findFacts = async (text: string, limit = 25): Promise<SavedFact[] | null> => (await readFacts(text, limit))?.facts ?? null;

/** The same, and whether the database held nothing at all on these words. A fact on a name the text says in full is kept however few of the words it holds. */
export async function readFacts(text: string, limit: number): Promise<{ facts: SavedFact[]; none: boolean } | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const terms = searchTerms(text);
  if (!terms.length) return { facts: [], none: false };
  // The database looks by name and by words through an index. A plain "contains" search read all 1.5 million facts and timed out.
  const { data, error } = await sb.rpc("saved_facts_for", { p_question: text, p_words: terms, p_limit: FACTS_READ });
  if (error) { console.error("horse wiki read", error.message); return null; }
  const rows = (data ?? []) as unknown as FactRow[];
  const names = saidNames(text, rows.map((r) => r.subject_ref));
  const need = terms.length <= 2 ? 1 : BARE_0_5;
  const groups = new Map<string, { score: number; rows: FactRow[] }>();
  for (const r of rows) {
    const score = scoreFact(terms, r);
    if (score < need && !names.has(r.subject_ref)) continue;
    const key = `${r.subject_kind}|${r.subject_ref.toLowerCase()}|${r.field}`;
    const g = groups.get(key) ?? { score, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  const now = Date.now();
  const top = [...groups.values()].sort((a, b) => Number(names.has(b.rows[0]!.subject_ref)) - Number(names.has(a.rows[0]!.subject_ref)) || b.score - a.score).slice(0, limit);
  const srcIds = [...new Set(top.flatMap((g) => g.rows.map((r) => r.source_id)).filter((x): x is string => !!x))];
  // Pages are read in a second query on purpose: facts and pages are linked two ways (source_id and known_fact_sources),
  // so a PostgREST embed fails with "more than one relationship". Do not embed web_sources here.
  const pages = new Map<string, { url_canonical: string; title: string | null }>();
  if (srcIds.length) {
    const { data: srcs } = await sb.from("web_sources").select("id,url_canonical,title").in("id", srcIds);
    for (const p of (srcs ?? []) as { id: string; url_canonical: string; title: string | null }[]) pages.set(p.id, p);
  }
  const facts = top
    .flatMap(({ score, rows: rs }) => {
      rs.sort((a, b) => b.trust_level - a.trust_level || b.sources_count - a.sources_count || b.last_confirmed_at.localeCompare(a.last_confirmed_at));
      const best = rs[0];
      if (!best) return [];
      const others = [...new Set(rs.slice(1).map((r) => r.value).filter((v) => v.toLowerCase() !== best.value.toLowerCase()))];
      return [{
        subject: best.subject_ref, field: best.field, value: best.value, unit: best.unit, as_of: best.as_of,
        fresh: !best.refresh_after || Date.parse(best.refresh_after) > now,
        sources_count: best.sources_count, trust: best.trust_level, status: best.status, other_values: others.slice(0, BARE_3),
        url: (best.source_id && pages.get(best.source_id)?.url_canonical) || null, title: (best.source_id && pages.get(best.source_id)?.title) || null, checked: best.last_confirmed_at.slice(0, BARE_10), app_path: best.app_path, named: names.has(best.subject_ref), match: score,
      }];
    });
  return { facts, none: rows.length === 0 };
}

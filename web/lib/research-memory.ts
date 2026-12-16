import "server-only";
import { supabaseService } from "@/lib/supabase/service";
import type { WebHit } from "@/lib/web-search";

// Research memory (Kinnon 2026-12-16: "save those responses in our database so it pulls from our info").
// Every web search the chat runs is saved: the pages (link, title, short extract, when checked) in
// horsegpt.web_sources, and the search itself in horsegpt.web_searches with a reuse window. The same search
// inside its window is answered from what we saved, with no new web search. Windows come from the kind of
// question: news 1 day, standings 7 days, past winners and results 30 days, rules 30 days, other 7 days.
// Tables and functions: web/supabase/migrations/20261216160000_horsegpt_research_memory.sql (server-only doors).

export type RefreshClass = "news" | "standings" | "final_result" | "rulebook" | "reference" | "other";

const DAY = 24 * 60 * 60;
const REUSE_SECONDS: Record<RefreshClass, number> = {
  news: 1 * DAY, standings: 7 * DAY, final_result: 30 * DAY, rulebook: 30 * DAY, reference: 30 * DAY, other: 7 * DAY,
};

// Pure: which kind of question this is, so we know how long a saved answer stays good.
export function refreshClassFor(query: string, now = new Date()): RefreshClass {
  const q = query.toLowerCase();
  if (/\b(news|latest|today|this week|outbreak|recall|update|right now|current(ly)?)\b/.test(q)) return "news";
  if (/\b(standings?|leads?|leader(board)?s?|top 15|qualif)/.test(q)) return "standings";
  if (/\b(rule|rulebook|allowed|withdrawal|penalt|format|division|split)/.test(q)) return "rulebook";
  const years = [...q.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  const thisYear = now.getUTCFullYear();
  if (/\b(won|winner|champion|results?|placed|average)\b/.test(q) && years.length && Math.max(...years) < thisYear) return "final_result";
  if (/\b(won|winner|champion)\b/.test(q)) return "standings"; // this season's winners can still change for a few days
  if (/\b(how (do|to)|what is|history|breed|signs|symptoms|feed|teach)\b/.test(q)) return "reference";
  return "other";
}

type Row = { id: string; url_canonical: string; title: string | null; snippet: string | null; last_checked_at: string };

// Saved results for these searches, when every one is still inside its window. null = search the web.
export async function savedSearch(queries: string[]): Promise<{ hits: WebHit[]; checked: string } | null> {
  const sb = supabaseService();
  if (!sb) return null;
  const seen = await Promise.all(queries.map((q) => sb.rpc("svc_search_seen", { p_query: q })));
  const ids: string[] = [];
  for (const { data, error } of seen) {
    if (error) { console.error("research memory read", error.message); return null; }
    const got = ((data ?? []) as { source_id: string }[]).map((r) => r.source_id);
    if (got.length === 0) return null;
    ids.push(...got);
  }
  const { data, error } = await sb.from("web_sources").select("id,url_canonical,title,snippet,last_checked_at").in("id", [...new Set(ids)]);
  if (error || !data?.length) return null;
  const byId = new Map((data as Row[]).map((r) => [r.id, r]));
  const hits = [...new Set(ids)].map((id) => byId.get(id)).filter((r): r is Row => !!r && !!r.snippet)
    .map((r) => ({ title: r.title || r.url_canonical, url: r.url_canonical, text: r.snippet!, date: r.last_checked_at.slice(0, 10) }));
  if (!hits.length) return null;
  const checked = (data as Row[]).map((r) => r.last_checked_at).sort()[0].slice(0, 10);
  return { hits, checked };
}

// Save what a web search found. Never blocks or breaks the answer: errors are only logged.
// Returns the saved page id for each link, so facts pulled from a page can point at it.
export async function saveSearch(queries: string[], hits: WebHit[], provider: string, conversationId?: string | null): Promise<Map<string, string>> {
  const byUrl = new Map<string, string>();
  const sb = supabaseService();
  if (!sb || hits.length === 0) return byUrl;
  try {
    const cls = refreshClassFor(queries.join(" "));
    const ids: string[] = [];
    const saved = await Promise.all(hits.map((h) => sb.rpc("svc_source_upsert", {
      p_url: h.url, p_title: h.title.slice(0, 300), p_snippet: h.text.slice(0, 2000), p_refresh_class: cls,
      p_conversation: conversationId ?? null,
    })));
    saved.forEach(({ data, error }, i) => {
      if (error) { console.error("research memory save page", error.message); return; }
      const id = ((data ?? []) as { source_id: string }[])[0]?.source_id;
      if (id) { ids.push(id); byUrl.set(hits[i].url, id); }
    });
    if (ids.length === 0) return byUrl;
    const rec = await Promise.all(queries.map((q) => sb.rpc("svc_search_record", {
      p_query: q, p_provider: provider, p_source_ids: ids, p_result_count: ids.length,
      p_reuse: `${REUSE_SECONDS[cls]} seconds`, p_conversation: conversationId ?? null,
    })));
    for (const { error } of rec) if (error) console.error("research memory save search", error.message);
  } catch (e) {
    console.error("research memory", (e as Error).message);
  }
  return byUrl;
}

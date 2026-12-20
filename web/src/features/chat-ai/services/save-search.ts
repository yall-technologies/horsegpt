import "server-only";
import { supabaseService } from "@core/supabase/service";
import { liveNumbers } from "@core/policy/live";
import type { WebHit } from "@core/ai";
import { RefreshClass } from "../domain/research-memory-shared";
import { refreshClassFor } from "./refresh-class-for";

const BARE_300 = 300;
const BARE_2000 = 2000;
const DAY_SECONDS = 86_400;

// How long a saved search is reused, per kind: admin settings web_fresh_*_days.
async function reuseSeconds(cls: RefreshClass): Promise<number> {
  const d = await liveNumbers(["web_fresh_news_days", "web_fresh_standings_days", "web_fresh_results_days",
    "web_fresh_rulebook_days", "web_fresh_reference_days", "web_fresh_other_days"] as const);
  const days: Record<RefreshClass, number> = {
    news: d.web_fresh_news_days, standings: d.web_fresh_standings_days, final_result: d.web_fresh_results_days,
    rulebook: d.web_fresh_rulebook_days, reference: d.web_fresh_reference_days, other: d.web_fresh_other_days,
  };
  return days[cls] * DAY_SECONDS;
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
      p_url: h.url, p_title: h.title.slice(0, BARE_300), p_snippet: h.text.slice(0, BARE_2000), p_refresh_class: cls,
      p_conversation: conversationId ?? null,
    })));
    saved.forEach(({ data, error }, i) => {
      if (error) { console.error("research memory save page", error.message); return; }
      const id = ((data ?? []) as { source_id: string }[])[0]?.source_id;
      if (id) { ids.push(id); const hit = hits[i]; if (hit) byUrl.set(hit.url, id); }
    });
    if (ids.length === 0) return byUrl;
    const reuse = await reuseSeconds(cls);
    const rec = await Promise.all(queries.map((q) => sb.rpc("svc_search_record", {
      p_query: q, p_provider: provider, p_source_ids: ids, p_result_count: ids.length,
      p_reuse: `${reuse} seconds`, p_conversation: conversationId ?? null,
    })));
    for (const { error } of rec) if (error) console.error("research memory save search", error.message);
  } catch (e) {
    console.error("research memory", (e as Error).message);
  }
  return byUrl;
}

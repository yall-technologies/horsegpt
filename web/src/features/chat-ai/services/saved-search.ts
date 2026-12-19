import "server-only";
import { supabaseService } from "@core/supabase/service";
import type { WebHit } from "@core/ai";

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
  const checked = (data as Row[]).map((r) => r.last_checked_at).sort()[0]?.slice(0, 10) ?? "";
  return { hits, checked };
}

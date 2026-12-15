import "server-only";

// Web lookups for the chat. Wikipedia is free and needs no key; Ollama's web search is used
// as well when OLLAMA_API_KEY is set. Results are trimmed so the model reads only what it needs.
export type WebHit = { title: string; url: string; text: string };

const UA = "HorseGPT/1.0 (support@horsegpt.com)";
const MAX_TEXT = 6000;

function trimAround(text: string, query: string) {
  if (text.length <= MAX_TEXT) return text;
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) { const i = lower.indexOf(w, 400); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at < 0 ? 0 : at - 1500);
  return text.slice(0, 1200) + "\n…\n" + text.slice(start, start + MAX_TEXT - 1200);
}

async function wikipedia(query: string, limit: number): Promise<WebHit[]> {
  const s = new URL("https://en.wikipedia.org/w/api.php");
  s.search = new URLSearchParams({ action: "query", list: "search", srsearch: query, srlimit: String(limit), format: "json", origin: "*" }).toString();
  const res = await fetch(s, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) return [];
  const titles = ((await res.json())?.query?.search ?? []).map((r: { title: string }) => r.title) as string[];
  if (titles.length === 0) return [];
  const e = new URL("https://en.wikipedia.org/w/api.php");
  e.search = new URLSearchParams({ action: "query", prop: "extracts", explaintext: "1", titles: titles.join("|"), format: "json", origin: "*" }).toString();
  const r2 = await fetch(e, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!r2.ok) return [];
  const pages = Object.values((await r2.json())?.query?.pages ?? {}) as { title: string; extract?: string }[];
  return titles
    .map((t) => pages.find((p) => p.title === t))
    .filter((p): p is { title: string; extract?: string } => !!p && !!p.extract)
    .map((p) => ({ title: `${p.title} (Wikipedia)`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, text: trimAround(p.extract!, query) }));
}

async function ollamaSearch(query: string, limit: number): Promise<WebHit[]> {
  const key = process.env.OLLAMA_API_KEY;
  if (!key) return [];
  const res = await fetch("https://ollama.com/api/web_search", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, max_results: limit }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  const rows = ((await res.json())?.results ?? []) as { title?: string; url: string; content?: string }[];
  return rows.map((r) => ({ title: r.title || r.url, url: r.url, text: trimAround(r.content ?? "", query) }));
}

export async function webSearch(query: string): Promise<WebHit[]> {
  const [web, wiki] = await Promise.allSettled([ollamaSearch(query, 4), wikipedia(query, 3)]);
  const out = [...(web.status === "fulfilled" ? web.value : []), ...(wiki.status === "fulfilled" ? wiki.value : [])];
  const seen = new Set<string>();
  return out.filter((h) => h.text && !seen.has(h.url) && seen.add(h.url)).slice(0, 6);
}

import "server-only";
import { gateway, generateText, isStepCount } from "ai";
import { relevantHits } from "./search-filter";
import { recordUsage, type UsageCtx } from "./usage";
import { liveNumbers } from "@core/policy/live";
import { askSearch } from "./ask-search";
import { placesFor, reportAccount, searchAccounts, type SearchAccount } from "./pool";

// Web lookups for the chat, like Perplexity: several search phrasings at once, fresh results, many sites.
// 1 and 3 are cloud services: they run only when Admin allows cloud AI for web search.
//   1. Ollama web search, with keys from the admin AI accounts pool (ollama.com accounts; Admin > AI accounts):
//      or the platform keys while the pool is empty; every phrasing searched at once.
//      A failing account reports to the circuit breaker and the next one is tried.
//   2. Wikipedia (free, no key) for background.
//   3. Perplexity Search through the AI Gateway, only when SEARCH_PERPLEXITY=1.
// Results are trimmed so the model reads only what it needs.
const BARE_3 = 3;
const BARE_6 = 6;
const BARE_1200 = 1200;
const BARE_1500 = 1500;
export type WebHit = { title: string; url: string; text: string; date?: string };
export type Recency = "day" | "week" | "month" | "year";

const UA = "HorseGPT/1.0 (support@horsegpt.com)";
const MAX_TEXT = 6000;
// The search runs inside one forced tool call of a small, cheap model. Change with SEARCH_DRIVER_MODEL.
const DRIVER = () => process.env.SEARCH_DRIVER_MODEL || "google/gemini-2.5-flash-lite";

function trimAround(text: string, query: string) {
  if (text.length <= MAX_TEXT) return text;
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > BARE_3);
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) { const i = lower.indexOf(w, 400); if (i >= 0 && (at < 0 || i < at)) at = i; }
  const start = Math.max(0, at < 0 ? 0 : at - BARE_1500);
  return text.slice(0, BARE_1200) + "\n…\n" + text.slice(start, start + MAX_TEXT - BARE_1200);
}

type PplxResult = { title: string; url: string; snippet: string; date?: string; lastUpdated?: string };

export async function perplexity(queries: string[], recency?: Recency, limit = 10): Promise<WebHit[]> {
  const q = queries.map((s) => s.trim()).filter(Boolean);
  if (q.length === 0) return [];
  const result = await generateText({
    model: gateway(DRIVER()),
    tools: {
      perplexity_search: gateway.tools.perplexitySearch({
        maxResults: limit, maxTokensPerPage: 1024, maxTokens: 12000, ...(recency ? { searchRecencyFilter: recency } : {}),
      }),
    },
    toolChoice: { type: "tool", toolName: "perplexity_search" },
    stopWhen: isStepCount(1),
    maxRetries: 0,
    timeout: 20_000,
    prompt: `Call perplexity_search once with exactly this query list (an array of strings, unchanged): ${JSON.stringify(q)}`,
  });
  const out: WebHit[] = [];
  for (const step of result.steps) {
    for (const tr of step.toolResults) {
      const o = tr.output as { results?: PplxResult[]; error?: string; message?: string };
      if (o?.error) throw new Error(`perplexity: ${o.error} ${o.message ?? ""}`);
      for (const r of o?.results ?? [])
        out.push({ title: r.title || r.url, url: r.url, text: trimAround(r.snippet ?? "", q[0] ?? ""), date: r.date || r.lastUpdated });
    }
  }
  return out;
}

async function wikipedia(query: string, limit: number, pageMs: number): Promise<WebHit[]> {
  const s = new URL("https://en.wikipedia.org/w/api.php");
  s.search = new URLSearchParams({ action: "query", list: "search", srsearch: query, srlimit: String(limit), format: "json", origin: "*" }).toString();
  const res = await fetch(s, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(pageMs) });
  if (!res.ok) return [];
  const titles = ((await res.json())?.query?.search ?? []).map((r: { title: string }) => r.title) as string[];
  if (titles.length === 0) return [];
  const e = new URL("https://en.wikipedia.org/w/api.php");
  e.search = new URLSearchParams({ action: "query", prop: "extracts", explaintext: "1", titles: titles.join("|"), format: "json", origin: "*" }).toString();
  const r2 = await fetch(e, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(pageMs) });
  if (!r2.ok) return [];
  const pages = Object.values((await r2.json())?.query?.pages ?? {}) as { title: string; extract?: string }[];
  return titles
    .map((t) => pages.find((p) => p.title === t))
    .filter((p): p is { title: string; extract?: string } => !!p && !!p.extract)
    .map((p) => ({ title: `${p.title} (Wikipedia)`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, "_"))}`, text: trimAround(p.extract!, query) }));
}

async function ollamaOne(accounts: SearchAccount[], query: string, limit: number, searchMs: number): Promise<WebHit[]> {
  let lastErr = "no Ollama account for web search (Admin > AI accounts)";
  for (const { account, apiKey, failed } of accounts) {
    const r = await askSearch(apiKey, { query, max_results: limit }, searchMs);
    if (!r.ok) {
      lastErr = r.error;
      failed?.(new Error(r.error)); // an account out of credits rests, so the next search doesn't try it first
      if (account) await reportAccount(account, false, `web search: ${lastErr}`);
      continue;
    }
    if (account) await reportAccount(account, true);
    return r.rows.map((row) => ({ title: row.title || row.url, url: row.url, text: trimAround(row.content ?? "", query) }));
  }
  if (accounts.length) throw new Error(`ollama web search: ${lastErr}`);
  return [];
}

// Every phrasing at once; results interleaved so each phrasing's best page comes first.
async function ollamaSearch(queries: string[], limit: number, searchMs: number): Promise<WebHit[]> {
  const accounts = await searchAccounts();
  const lists = await Promise.allSettled(queries.map((q) => ollamaOne(accounts, q, limit, searchMs)));
  const ok = lists.filter((l): l is PromiseFulfilledResult<WebHit[]> => l.status === "fulfilled").map((l) => l.value);
  if (ok.length === 0 && lists.length) throw (lists[0] as PromiseRejectedResult).reason;
  const out: WebHit[] = [];
  for (let i = 0; i < limit; i++) for (const l of ok) { const hit = l[i]; if (hit) out.push(hit); }
  return out;
}

// One site rarely holds the whole answer: keep at most 3 pages per site so answers draw on several sources.
function spread(hits: WebHit[], max: number) {
  const seen = new Set<string>();
  const perHost = new Map<string, number>();
  const out: WebHit[] = [];
  for (const h of hits) {
    if (!h.text || seen.has(h.url)) continue;
    let host = "";
    try { host = new URL(h.url).hostname.replace(/^www\./, ""); } catch { continue; }
    const n = perHost.get(host) ?? 0;
    if (n >= BARE_3) continue;
    seen.add(h.url); perHost.set(host, n + 1); out.push(h);
    if (out.length >= max) break;
  }
  return out;
}

export type SearchReport = { hits: WebHit[]; providers: string[]; failed: string[] };

const MS = 1000;
// Admin dials (settings web_search_*; Perplexity's price per search is research_cost_per_search_usd).
const dials = () => liveNumbers(["web_search_max_queries", "web_search_max_results", "web_search_page_wait_seconds",
  "web_search_wait_seconds", "research_cost_per_search_usd"] as const);

export async function webSearch(queries: string | string[], opts: { recency?: Recency; max?: number; usage?: UsageCtx } = {}): Promise<SearchReport> {
  const d = await dials();
  const list = (Array.isArray(queries) ? queries : [queries]).map((s) => s.trim()).filter(Boolean).slice(0, d.web_search_max_queries);
  const pageMs = d.web_search_page_wait_seconds * MS, searchMs = d.web_search_wait_seconds * MS;
  const cloud = (await placesFor("search")).includes("cloud");
  const usePplx = cloud && process.env.SEARCH_PERPLEXITY === "1";
  // Perplexity Search runs only when SEARCH_PERPLEXITY=1 (it bills the AI Gateway, which Kinnon does not use).
  const [pplx, web, wiki] = await Promise.allSettled([
    usePplx ? perplexity(list, opts.recency) : Promise.resolve([]),
    cloud ? ollamaSearch(list, BARE_6, searchMs) : Promise.reject(new Error("cloud AI is off for web search")),
    list[0] ? wikipedia(list[0], 2, pageMs) : Promise.resolve([]),
  ]);
  const t0 = Date.now();
  if (usePplx)
    await recordUsage({ provider: "perplexity", model: "perplexity-search", route: "search", job: "search", ms: Date.now() - t0, costUsd: d.research_cost_per_search_usd * list.length, outcome: pplx.status === "fulfilled" ? "ok" : "failed" }, opts.usage);
  const failed: string[] = [];
  const providers: string[] = [];
  const take = (name: string, r: PromiseSettledResult<WebHit[]>) => {
    if (r.status === "rejected") { failed.push(name); console.error("web search", name, String(r.reason).slice(0, 200)); return []; }
    if (r.value.length) providers.push(name);
    return r.value;
  };
  const all = [...take("perplexity", pplx), ...take("ollama", web), ...take("wikipedia", wiki)];
  // Pages that share no word with the question are dropped.
  return { hits: spread(relevantHits(all, list), Math.min(opts.max ?? d.web_search_max_results, d.web_search_max_results)), providers, failed };
}

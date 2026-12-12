/** One piece of real data the answer can point to. */
export interface Evidence {
  id: string;
  /** Where it came from, for example "reference.results" or "NBHA 2025 world show results PDF". */
  source: string;
  title: string;
  text: string;
  /** The date the data is current to (YYYY-MM-DD). Shown with every answer. */
  dataDate: string;
  url?: string;
}

export interface ScoredEvidence extends Evidence {
  score: number;
}

export interface Retriever {
  search(query: string, k: number): Promise<ScoredEvidence[]>;
}

const STOP = new Set(
  'a an and are at be by did do does for from had has have how i in is it its of on or the to was were what when where which who why with'.split(' '),
);

export function tokens(s: string): string[] {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}.\s]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.replace(/^\.+|\.+$/g, ''))
    .filter((t) => t && !STOP.has(t));
}

/**
 * BM25 ranking over documents held in memory. Good for tests, the eval set and small data packs.
 * Big tables use the database retriever instead.
 */
export function memoryRetriever(docs: Evidence[], opts: { minScore?: number } = {}): Retriever {
  const k1 = 1.2;
  const b = 0.75;
  const docTokens = docs.map((d) => tokens(`${d.title} ${d.title} ${d.text}`));
  const avgLen = docTokens.reduce((s, t) => s + t.length, 0) / Math.max(1, docTokens.length);
  const df = new Map<string, number>();
  for (const t of docTokens) for (const term of new Set(t)) df.set(term, (df.get(term) ?? 0) + 1);
  const minScore = opts.minScore ?? 1.0;

  return {
    async search(query: string, k: number) {
      const q = [...new Set(tokens(query))];
      const scored = docs.map((d, i) => {
        const dt = docTokens[i]!;
        let score = 0;
        for (const term of q) {
          const tf = dt.filter((x) => x === term).length;
          if (!tf) continue;
          const idf = Math.log(1 + (docs.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
          score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * dt.length) / avgLen)));
        }
        return { ...d, score };
      });
      return scored
        .filter((d) => d.score >= minScore)
        .sort((a, b2) => b2.score - a.score)
        .slice(0, k);
    },
  };
}

export interface PostgrestOptions {
  /** Project REST address, for example https://<ref>.supabase.co/rest/v1 */
  baseUrl: string;
  /** A read-only key. Never the service key. */
  apiKey: string;
  /** A view made for search, with columns id, source, title, text, data_date, url and a tsvector column. */
  view: string;
  searchColumn: string;
  fetchImpl?: typeof fetch;
}

/** Reads from a database search view over HTTPS. Read-only by design: it only ever sends GET. */
export function postgrestRetriever(opts: PostgrestOptions): Retriever {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl.replace(/\/+$/, '');
  return {
    async search(query: string, k: number) {
      const terms = tokens(query).join(' ');
      if (!terms) return [];
      const url = `${base}/${encodeURIComponent(opts.view)}?select=id,source,title,text,data_date,url&${encodeURIComponent(opts.searchColumn)}=wfts.${encodeURIComponent(terms)}&limit=${k}`;
      const res = await doFetch(url, { method: 'GET', headers: { apikey: opts.apiKey, authorization: `Bearer ${opts.apiKey}` } });
      if (!res.ok) throw new Error(`Data search failed with HTTP ${res.status}`);
      const rows = (await res.json()) as { id: string | number; source: string; title: string; text: string; data_date: string; url?: string }[];
      return rows.map((r, i) => ({ id: String(r.id), source: r.source, title: r.title, text: r.text, dataDate: r.data_date, url: r.url ?? undefined, score: k - i }));
    },
  };
}

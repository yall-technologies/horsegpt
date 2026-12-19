import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { supabaseService } from "@core/supabase/service";
import { loadRows, type Loaded } from "@core/data/safe";
import { shortCached } from "@core/data/user-cache";
import { FEED_MAX_BYTES, FEED_TIMEOUT_MS, parseFeed, type FeedItem } from "@/lib/news-core";

// Horse news and podcasts (migration 20261217040000_horsegpt_wave5_content.sql).
//   news_feed(scope 'all'|'following', topic, source, before, limit) -> headlines members may see
//   news_sources (members read feeds with status 'ok'; admins read and write all), news_follows (own rows)
//   svc_news_claim(limit, source) / svc_news_ingest(source, ok, error, items) -> server only (secret key)
// Feeds are read here on the server (5 second limit, 2 MB at most), at most every 30 minutes per feed.

export const NEWS_PAGE = 30;

export type NewsItem = {
  id: string; title: string; link: string; published_at: string | null; summary: string | null;
  audio_url: string | null; audio_type: string | null; source_id: string; source_name: string; source_kind: "publication" | "podcast";
  site_url: string | null; topics: string[];
};
export type NewsSource = {
  id: string; name: string; kind: "publication" | "podcast"; site_url: string | null; feed_url: string; topics: string[];
  status: "unchecked" | "ok" | "failing" | "off"; last_fetched_at: string | null; last_ok_at: string | null; last_error: string | null;
};
export type NewsFollow = { kind: "source" | "topic"; target: string };

export async function listNews(o: { scope: "all" | "following"; topic?: string | null; source?: string | null; podcasts?: boolean; before?: string | null; wide?: boolean }): Promise<Loaded<NewsItem>> {
  const shared = o.scope === "all" && !o.before;
  const key = `news:${o.topic ?? ""}:${o.source ?? ""}:${o.podcasts || o.wide ? 60 : NEWS_PAGE}`;
  const load = async () => {
  const sb = await supabaseServer();
  const r = await loadRows<NewsItem>(sb.rpc("news_feed", {
    p_scope: o.scope, p_topic: o.topic ?? null, p_source: o.source ?? null, p_before: o.before ?? null, p_limit: o.podcasts || o.wide ? 60 : NEWS_PAGE,
  }));
  if (shared && r.state !== "ok") throw r; // never keep a failed load
  return r;
  };
  const r: Loaded<NewsItem> = shared ? await shortCached(key, 60_000, load).catch((e: Loaded<NewsItem>) => e) : await load();
  if (o.podcasts) return { ...r, rows: r.rows.filter((x) => x.source_kind === "podcast" || x.audio_url).slice(0, NEWS_PAGE) };
  return r;
}

export async function listSources(): Promise<Loaded<NewsSource>> {
  const sb = await supabaseServer();
  return loadRows<NewsSource>(sb.from("news_sources")
    .select("id,name,kind,site_url,feed_url,topics,status,last_fetched_at,last_ok_at,last_error").order("name").limit(300));
}

export async function myNewsFollows(): Promise<Loaded<NewsFollow>> {
  const sb = await supabaseServer();
  return loadRows<NewsFollow>(sb.from("news_follows").select("kind,target").limit(300));
}

// Read one feed. Never throws.
export async function fetchFeed(url: string): Promise<{ ok: true; items: FeedItem[] } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(FEED_TIMEOUT_MS),
      redirect: "follow",
      cache: "no-store",
      headers: { accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8", "user-agent": "HorseGPT news reader" },
    });
    if (!res.ok) return { ok: false, error: `The feed answered ${res.status}` };
    if (!res.url.startsWith("https://")) return { ok: false, error: "The feed moved to an address that isn't https" };
    const reader = res.body?.getReader();
    if (!reader) return { ok: false, error: "The feed was empty" };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > FEED_MAX_BYTES) {
        await reader.cancel();
        return { ok: false, error: "The feed is too big" };
      }
      chunks.push(value);
    }
    const xml = new TextDecoder("utf-8").decode(Buffer.concat(chunks));
    const parsed = parseFeed(xml, res.url);
    if (parsed.items.length === 0) return { ok: false, error: "No stories found in the feed" };
    return { ok: true, items: parsed.items };
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    return { ok: false, error: name === "TimeoutError" || name === "AbortError" ? "The feed took longer than 5 seconds" : "The feed couldn't be reached" };
  }
}

// Read the feeds that are due (or one named feed). Needs the server's secret key; without it nothing happens.
// Returns how many feeds were read.
export async function refreshNews(source?: string): Promise<number> {
  const svc = supabaseService();
  if (!svc) return 0;
  try {
    const { data, error } = await svc.rpc("svc_news_claim", { p_limit: 6, p_source: source ?? null });
    if (error || !Array.isArray(data) || data.length === 0) return 0;
    await Promise.all((data as { id: string; feed_url: string }[]).map(async (s) => {
      const r = await fetchFeed(s.feed_url);
      await svc.rpc("svc_news_ingest", {
        p_source: s.id, p_ok: r.ok, p_error: r.ok ? null : r.error, p_items: r.ok ? r.items : [],
      });
    }));
    return data.length;
  } catch {
    return 0;
  }
}

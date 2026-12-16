import "server-only";
import { feedUrlProblem, parseFeed, type FeedItem } from "./feed";

// Fetches a public RSS/Atom feed for its headlines (title, link, date). Cached for 30 minutes by Next's data cache,
// so a busy News page doesn't call the source every time. Redirects are checked one by one (no private hosts).
// LEARN_FEEDS_ALLOW_LOCAL=1 lets the click-through tests use the local test feed server; never set it in production.
const UA = "HorseGPT (support@horsegpt.com)";
const MAX_BYTES = 2_000_000;
export const allowLocalFeeds = () => process.env.LEARN_FEEDS_ALLOW_LOCAL === "1";

export type FetchedFeed = { items: FeedItem[]; title: string | null; error: string | null };

export async function fetchFeed(url: string, opts: { fresh?: boolean; max?: number } = {}): Promise<FetchedFeed> {
  let at = url;
  try {
    for (let hop = 0; hop < 4; hop++) {
      const problem = feedUrlProblem(at, allowLocalFeeds());
      if (problem) return { items: [], title: null, error: problem };
      const res = await fetch(at, {
        headers: { "User-Agent": UA, Accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.1" },
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
        ...(opts.fresh ? { cache: "no-store" as const } : { next: { revalidate: 1800 } }),
      });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        at = new URL(res.headers.get("location")!, at).toString();
        continue;
      }
      if (!res.ok) return { items: [], title: null, error: `The feed answered with error ${res.status}.` };
      const len = Number(res.headers.get("content-length") ?? 0);
      if (len > MAX_BYTES) return { items: [], title: null, error: "The feed is too big to read." };
      const text = (await res.text()).slice(0, MAX_BYTES);
      const parsed = parseFeed(text, opts.max ?? 20);
      if (!parsed.items.length) return { items: [], title: parsed.title, error: "No headlines found. Check that this is an RSS or Atom feed address." };
      return { items: parsed.items, title: parsed.title, error: null };
    }
    return { items: [], title: null, error: "The feed sent us through too many redirects." };
  } catch (e) {
    const timeout = e instanceof Error && /timeout|abort/i.test(e.name + e.message);
    return { items: [], title: null, error: timeout ? "The feed took too long to answer." : "We couldn't reach the feed." };
  }
}

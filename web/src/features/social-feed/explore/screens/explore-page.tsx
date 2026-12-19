import Link from "next/link";
import type { Metadata } from "next";
import { EmptyState, PageHeader, buttonClass } from "@core/ui";
import { CAP_LINE } from "../../config/caps";
import { socialLimits } from "../../config/limits";
import { socialSwitch } from "../../config/switches";
import { trending } from "../../hashtags/hashtag-data";
import { PostFeed } from "../../posts/post-feed";
import { LoadFailed } from "../../posts/states";
import { clearSearchesAction } from "../explore-actions";
import { popularPosts, recentSearches, saveSearch, searchPosts } from "../explore-data";
import { HitList } from "../hit-list";

export const exploreMetadata: Metadata = { title: "Explore" };
const chip = "inline-flex min-h-12 items-center rounded-full border border-line px-4 font-semibold";

// W35: search posts, recent searches, trending tags, hubs and popular posts.
export async function ExploreScreen({ searchParams }: { searchParams: Promise<{ q?: string; before?: string }> }) {
  const sp = await searchParams;
  if (!(await socialSwitch("social_explore"))) return <EmptyState icon="search" title="Explore is switched off" body="Your feed and hubs still work." action={{ label: "Back to the feed", href: "/feed" }} />;
  const L = await socialLimits();
  const q = (sp.q ?? "").trim().slice(0, CAP_LINE);
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const now = new Date();
  const form = (
    <form action="/explore" role="search" className="flex gap-2">
      <label htmlFor="explore-q" className="sr-only">Search posts</label>
      <input id="explore-q" name="q" type="search" defaultValue={q} maxLength={CAP_LINE} placeholder="Search posts" className="input min-h-12 flex-1" />
      <button type="submit" className={buttonClass("primary", "md")}>Search</button>
    </form>
  );
  if (q) {
    if (!before) await saveSearch(q);
    const hits = await searchPosts(q, L.social_search_results, before);
    const last = hits.rows.at(-1);
    return (
      <div className="mx-auto grid max-w-[680px] gap-3">
        <PageHeader title="Explore" />{form}
        {hits.state === "error" ? <LoadFailed what="the search" href={`/explore?q=${encodeURIComponent(q)}`} />
          : hits.rows.length === 0 ? <p className="text-muted">No posts you can see match &ldquo;{q}&rdquo;.</p> : <HitList hits={hits.rows} now={now} />}
        {hits.rows.length >= L.social_search_results && last && <Link href={`/explore?q=${encodeURIComponent(q)}&before=${encodeURIComponent(last.created_at)}`} className="font-semibold">More results</Link>}
      </div>
    );
  }
  const [recent, trend, popular] = await Promise.all([recentSearches(L.social_recent_searches), trending(L.social_trend_days, L.social_trend_count), popularPosts(L.social_popular_days, L.social_popular_count)]);
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <PageHeader title="Explore" sub="Search every post you can see, and find what's popular this week." />{form}
      {recent.length > 0 && (
        <section className="grid gap-2"><h2>Recent searches</h2>
          <ul className="flex flex-wrap gap-2">{recent.map((r) => <li key={r}><Link href={`/explore?q=${encodeURIComponent(r)}`} className={chip}>{r}</Link></li>)}</ul>
          <form action={clearSearchesAction}><button type="submit" className="min-h-12 font-semibold text-muted underline">Clear recent searches</button></form>
        </section>
      )}
      <section className="grid gap-2"><h2>Trending tags</h2>
        {trend.rows.length === 0 ? <p className="text-muted">Nothing trending yet.</p> : <ul className="flex flex-wrap gap-2">{trend.rows.map((t) => <li key={t.id}><Link href={`/tags/${t.tag}`} className={chip}>#{t.tag}</Link></li>)}</ul>}
        <Link href="/hubs" className="font-semibold underline">All discipline hubs</Link>
      </section>
      <section className="grid gap-2"><h2>Popular</h2>
        {popular.length === 0 ? <p className="text-muted">No popular posts yet.</p> : <PostFeed posts={popular} base="/explore" pageSize={popular.length + 1} />}
      </section>
    </div>
  );
}

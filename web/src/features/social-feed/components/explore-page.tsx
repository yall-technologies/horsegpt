import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { listFollowSuggestions } from "@/lib/data/follow-suggestions";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { FollowSuggestions } from "@/components/people/follow-suggestions";
import { liveText } from "@core/policy/live";
import { EmptyState } from "@core/ui/empty-state";
import { trendingTopics } from "../data/numbers";
import { moreSwitches } from "../data/more-switches";
import { feedSwitches } from "../data/switches";
import { nextPage, pageOf } from "../domain/paging";
import { hubsOf } from "../domain/topics";
import { FeedFrame } from "./feed-frame";
import { PostList } from "./post-list";

const WORDS_MAX = 80;
const TO_FOLLOW = 4;
const CHIP = "inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-4 text-[15px] font-semibold text-ink no-underline hover:bg-soft hover:text-ink";

/** Search posts, see what's popular, and open a discipline. */
export async function ExplorePage({ searchParams }: { searchParams: Promise<{ q?: string; before?: string; skip?: string }> }) {
  const sp = await searchParams, page = pageOf(sp), words = (sp.q ?? "").trim().slice(0, WORDS_MAX);
  if (!(await feedSwitches()).explore) return <FeedFrame title="Explore"><EmptyState icon="search" title="Explore is switched off right now" action={{ label: "Back to the feed", href: "/feed" }} /></FeedFrame>;
  const [list, trending, hubs, people, { help }] = await Promise.all([listPosts(words ? { tab: "search", key: words, ...page } : { tab: "explore", ...page }), trendingTopics(), liveText("social_hubs").then(hubsOf), words ? null : listFollowSuggestions(), moreSwitches()]);
  const base = words ? `/feed/explore?q=${encodeURIComponent(words)}` : "/feed/explore", first = !page.before && !page.skip;
  return (
    <FeedFrame title="Explore" sub="Posts everyone can see, by topic or by what's popular now.">
      <form role="search" action="/feed/explore" className="flex gap-2">
        <label htmlFor="explore-q" className="sr-only">Search posts</label>
        <input id="explore-q" name="q" type="search" defaultValue={words} placeholder="Search posts and places" className="input min-h-12 min-w-0 flex-1" />
        <button type="submit" className="min-h-12 rounded-[12px] bg-ink px-5 font-semibold text-white">Search</button>
      </form>
      <p className="flex flex-wrap gap-x-5">{help && <Link href={`/feed/ask${words ? `?q=${encodeURIComponent(words)}` : ""}`} className="inline-flex min-h-12 items-center font-semibold">Ask the posts a question</Link>}<Link href="/feed/recommended" className="inline-flex min-h-12 items-center font-semibold">What members recommend</Link></p>
      {!words && first && (
        <>
          <section aria-labelledby="hubs-h" className="grid gap-2"><h2 id="hubs-h" className="text-[18px]">By discipline</h2>
            <ul className="flex flex-wrap gap-2">{hubs.map((h) => <li key={h.name}><Link href={`/feed/topic/${h.topics.map(encodeURIComponent).join(",")}?name=${encodeURIComponent(h.name)}`} className={CHIP}>{h.name}</Link></li>)}</ul>
          </section>
          {trending.rows.length > 0 && (
            <section aria-labelledby="trend-h" className="grid gap-2"><h2 id="trend-h" className="text-[18px]">Talked about this week</h2>
              <ul className="flex flex-wrap gap-2">{trending.rows.map((t) => <li key={t.topic}><Link href={`/feed/topic/${encodeURIComponent(t.topic)}`} className={CHIP}>#{t.topic}<span className="num text-muted">{t.posts}<span className="sr-only"> posts</span></span></Link></li>)}</ul>
            </section>
          )}
          {people && people.rows.length > 0 && <FollowSuggestions list={people.rows.slice(0, TO_FOLLOW)} back="/feed/explore" />}
        </>
      )}
      <h2 className="text-[18px]">{words ? `Posts with "${words}"` : "Popular now"}</h2>
      {list.state !== "ok" ? <LoadFailed what="these posts" href={base} /> : list.rows.length === 0
        ? <EmptyState icon="search" title={words ? "No posts with those words" : "Nothing here yet"} body={words ? "Try one word, a horse's name or a place." : "Posts shared with everyone show here."} />
        : <PostList posts={list.rows} now={new Date()} first={first ? undefined : base} next={nextPage(base, page, list.rows.length, FEED_PAGE, !words, list.rows.at(-1)?.created_at)} />}
    </FeedFrame>
  );
}

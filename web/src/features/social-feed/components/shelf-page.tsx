import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import type { FeedPost } from "@/lib/social-card";
import { liveNumbers } from "@core/policy/live";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { Tabs } from "@core/ui/tabs";
import { postDo } from "../actions/post-do";
import { feedSwitches } from "../data/switches";
import { SHELVES, shelfOf } from "../domain/tabs";
import { nextPage, pageOf } from "../domain/paging";
import { FeedFrame } from "./feed-frame";
import { LifeMoments } from "./life-moments";
import { PostCard } from "./post-card";
import { PostList } from "./post-list";
import { QuickForm } from "./quick-form";
import { ShownTab } from "./shown-tab";

const Kept = ({ posts }: { posts: FeedPost[] }) => (
  <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
    {posts.map((p) => <li key={p.id} className="grid grid-cols-[minmax(0,1fr)] gap-2"><PostCard post={p} now={new Date()} /><QuickForm action={postDo} hidden={{ post: p.id, what: "restore" }}><button type="submit" className={buttonClass("secondary", "sm", "justify-self-start")}>Bring it back</button></QuickForm></li>)}
  </ul>
);

/** My own posts that aren't in anybody's feed: drafts, waiting for their time, past years, archived and deleted. */
export async function ShelfPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string }> }) {
  const q = await searchParams, shelf = shelfOf(q.show), page = pageOf(q), base = `/feed/mine?show=${shelf}`;
  const [on, list, { post_restore_days: days }] = await Promise.all([feedSwitches(), listPosts({ tab: shelf, before: page.before }), liveNumbers(["post_restore_days"])]);
  const shown = SHELVES.filter((s) => (s.key !== "scheduled" || on.schedule) && (s.key !== "mystories" || on.stories));
  const next = nextPage(base, page, list.rows.length, FEED_PAGE, false, list.rows.at(-1)?.created_at);
  return (
    <FeedFrame title="My posts" sub="Posts only you can see from here.">
      <ShownTab current={shelf}><Tabs label="My posts" current={shelf} items={shown.map((s) => ({ key: s.key, label: s.label, href: `/feed/mine?show=${s.key}` }))} /></ShownTab>
      {shelf === "memories" && !page.before && <LifeMoments />}
      {shelf === "deleted" && <p className="text-muted">Deleted posts stay here for {days} days, then they&rsquo;re gone for good.</p>}
      {list.state !== "ok" ? <LoadFailed what="your posts" href={base} />
        : list.rows.length === 0 ? <EmptyState icon="newsfeed" title="Nothing here" body={SHELVES.find((s) => s.key === shelf)?.empty} action={{ label: "Write a post", href: "/feed/new" }} />
        : shelf === "archive" || shelf === "deleted" ? <Kept posts={list.rows} />
        : <PostList posts={list.rows} now={new Date()} next={next} first={page.before ? base : undefined} />}
    </FeedFrame>
  );
}

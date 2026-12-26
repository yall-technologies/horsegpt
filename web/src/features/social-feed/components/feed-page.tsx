import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import { ButtonLink } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { PageHeader } from "@core/ui/page-header";
import { Tabs } from "@core/ui/tabs";
import { send } from "../data/call";
import { moreSwitches } from "../data/more-switches";
import { myTime } from "../data/moments";
import { mySocialPrefs } from "../data/people";
import { feedSwitches } from "../data/switches";
import { FEED_TABS, feedTab, isRanked, type FeedTab } from "../domain/tabs";
import { nextPage, pageOf } from "../domain/paging";
import { AlertLine } from "./alert-line";
import { FeedLinks } from "./feed-links";
import { FirstFeed } from "./first-feed";
import { FriendsGoal } from "./friends-goal";
import { LifeMoments } from "./life-moments";
import { NearShows } from "./near-shows";
import { PostList } from "./post-list";
import { StoryTray } from "./story-tray";
import { ShownTab } from "./shown-tab";
import { TimeKeeper } from "./time-keeper";

const DAY_LETTERS = 10; // 2026-12-26
const NEW_POST = { label: "Write a post", href: "/feed/new" };
const FIND = { label: "Find people and farms to follow", href: "/people" };
const EMPTY: Record<Exclude<FeedTab, "following">, ReactNode> = {
  foryou: <EmptyState icon="newsfeed" title="Nothing picked for you yet" body="Follow a few people and tags, react and save. The posts you're likeliest to care about come first here." action={FIND} />,
  friends: <EmptyState icon="newsfeed" title="No posts from friends yet" body="A friend is someone you follow who follows you back." action={FIND} />,
  favorites: <EmptyState icon="star" title="No favorites yet" body="Mark the people and pages you never want to miss as favorites, and only their posts show here." action={{ label: "Pick favorites", href: "/feed/people" }} />,
  near: <EmptyState icon="pin" title="No posts near you yet" body="Posts from members and pages in your state show here. Your state comes from your account." action={NEW_POST} />,
  everyone: <EmptyState icon="newsfeed" title="No posts yet" body="When members share a post with everyone on HorseGPT, it shows here." action={NEW_POST} />,
};
const FirstPosts = ({ now }: { now: Date }) => (
  <>
    <EmptyState icon="newsfeed" title="Make this feed yours" body="Follow riders, farms, horses and events to see their posts here. Or share your first ride or result." action={{ label: "Find people and farms to follow", href: "/profiles" }}>
      <Link href="/feed/new" className="inline-flex min-h-12 items-center font-semibold">Write your first post</Link>
    </EmptyState>
    <FirstFeed now={now} />
  </>
);

export async function FeedPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string; skip?: string; at?: string }> }) {
  const q = await searchParams;
  const tab = feedTab(q.show), page = pageOf(q), first = !page.before && !page.skip;
  const base = tab === "following" ? "/feed" : `/feed?show=${tab}`;
  if (first) await send("posts_publish_due", {}); // posts set to go up by now go up first
  const [on, more, feed, prefs, time] = await Promise.all([feedSwitches(), moreSwitches(), listPosts({ tab, ...page }), mySocialPrefs(), myTime()]);
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[680px] grid-cols-[minmax(0,1fr)] gap-3">
      <PageHeader title="Feed" sub="Rides, results, horses and barn news from who you follow."
        action={<ButtonLink href="/feed/new" variant="primary" icon="plus">New post</ButtonLink>} />
      <TimeKeeper breakAfter={prefs.break_minutes} already={time.rows[0]?.on_day === now.toISOString().slice(0, DAY_LETTERS) ? time.rows[0].seconds : 0} />
      {more.alerts && first && <Suspense><AlertLine /></Suspense>}
      {on.stories && first && <StoryTray />}
      <FeedLinks on={{ ...on, ...more }} />
      <ShownTab current={tab}><Tabs label="Which posts" current={tab} items={FEED_TABS.map((t) => ({ key: t.key, label: t.label, href: t.key === "following" ? "/feed" : `/feed?show=${t.key}` }))} /></ShownTab>
      {tab === "friends" && first && <FriendsGoal />}
      {tab === "near" && first && <NearShows at={q.at} />}
      {tab === "following" && first && <Suspense><LifeMoments /></Suspense>}
      {feed.state !== "ok" ? <LoadFailed what="the feed" href={base} />
        : feed.rows.length > 0 ? <PostList posts={feed.rows} now={now} first={first ? undefined : base} catchUp={tab === "following"} next={nextPage(base, page, feed.rows.length, FEED_PAGE, isRanked(tab), feed.rows.at(-1)?.created_at)} />
        : !first ? <EmptyState icon="newsfeed" title="No older posts" body="You've seen everything." action={{ label: "Back to the newest", href: base }} />
        : tab === "following" ? <FirstPosts now={now} /> : EMPTY[tab]}
    </div>
  );
}

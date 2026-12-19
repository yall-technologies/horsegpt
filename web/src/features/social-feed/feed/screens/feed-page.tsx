import Link from "next/link";
import { breaks } from "../../keep/keep-data";
import { TimeTicker } from "../../keep/keep-forms";
import { richFor } from "../../posts/rich-data";
import { StoriesTray } from "../../stories/stories-tray";
import { AlertBanner } from "../../local/alert-banner";
import { PendingPosts } from "../../posts/pending-posts";
import type { Metadata } from "next";
import { listFeed, type FeedScope } from "../social-data";
import { isUuid } from "../../domain/social-core";
import { orderedTabs } from "../../controls/feed-tabs";
import { myPinnedFeeds } from "../../controls/control-data";
import { socialLimits } from "../../config/limits";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { PostCard } from "../../posts/post-card";
import { LoadFailed } from "../../posts/states";

const EMPTY: Partial<Record<FeedScope, string>> = {
  nearby: "When members in your state share a post, it shows here. Add your state on your member page to see them.",
  friends: "Posts from your friends show here. Add friends from their member pages.",
  favorites: "Put people on your Favorites list and their posts show here.",
  list: "Posts from the people on this list show here.",
  tags: "Follow a #tag or a discipline hub and its posts show here.",
};
export const feedMetadata: Metadata = { title: "Feed" };
const SCOPES: Record<string, FeedScope> = { everyone: "everyone", for_you: "for_you", nearby: "nearby", friends: "friends", favorites: "favorites", list: "list", tags: "tags" };

export async function FeedScreen({ searchParams }: { searchParams: Promise<{ show?: string; before?: string; list?: string }> }) {
  const sp = await searchParams;
  const list = sp.list && isUuid(sp.list) ? sp.list : null;
  const scope: FeedScope = SCOPES[sp.show ?? ""] === "list" && !list ? "following" : SCOPES[sp.show ?? ""] ?? "following";
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const [feed, L, pinned, brk] = await Promise.all([listFeed(scope, before, list), socialLimits(), myPinnedFeeds(), breaks()]);
  const now = new Date();
  const base = scope === "following" ? "/feed" : scope === "list" ? `/feed?show=list&list=${list}` : `/feed?show=${scope}`;
  const last = feed.rows.at(-1);
  const rich = await richFor(feed.rows.map((p) => p.id));
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <PageHeader title="Feed" sub="Rides, results, horses and barn news from who you follow."
        action={<ButtonLink href="/feed/new" variant="primary" icon="plus" className="max-md:hidden">New post</ButtonLink>} />
      <ButtonLink href="/feed/new" variant="primary" icon="plus" className="mb-2 w-full md:hidden">New post</ButtonLink>
      <div className="mb-2 flex flex-wrap gap-4"><Link href="/people" className="inline-flex min-h-12 items-center font-semibold underline">Find people to follow</Link><Link href="/settings/feed" className="inline-flex min-h-12 items-center font-semibold underline">Feed settings</Link><Link href="/saved" className="inline-flex min-h-12 items-center font-semibold underline">Saved</Link><Link href="/challenges" className="inline-flex min-h-12 items-center font-semibold underline">Challenges</Link></div>
      <TimeTicker breakAfter={brk.break_after_minutes} />
      <Tabs label="Which posts" current={scope} items={orderedTabs(pinned)} />
      <div className="mb-2 empty:hidden"><AlertBanner /></div>
      <StoriesTray limit={L.social_feed_page_size} />
      <div className="mb-3 empty:hidden"><PendingPosts /></div>
      {feed.state === "missing" ? (
        <EmptyState icon="newsfeed" title="The feed isn't switched on yet"
          body="Posts from the people, farms, horses and events you follow will show here. You can follow pages now, and their posts appear once the feed opens."
          action={{ label: "Find people and farms", href: "/profiles" }} />
      ) : feed.state === "error" ? (
        <LoadFailed what="the feed" href={base} />
      ) : feed.rows.length === 0 ? (
        before ? (
          <EmptyState icon="newsfeed" title="No older posts" body="You've seen everything." action={{ label: "Back to the newest", href: base }} />
        ) : scope === "following" ? (
          <EmptyState icon="newsfeed" title="Nothing here yet"
            body="Follow riders, farms, horses and events to see their posts here. Or share your first ride or result."
            action={{ label: "Find people and farms to follow", href: "/profiles" }}>
            <Link href="/feed/new" className="inline-flex min-h-12 items-center font-semibold">Write your first post</Link>
          </EmptyState>
        ) : (
          <EmptyState icon="newsfeed" title="No posts yet"
            body={EMPTY[scope] ?? "When members share a post with everyone on HorseGPT, it shows here."}
            action={scope === "tags" ? { label: "Hubs and tags", href: "/hubs" } : scope === "friends" || scope === "favorites" || scope === "list" ? { label: "Your friends and lists", href: "/lists" } : { label: "Write a post", href: "/feed/new" }} />
        )
      ) : (
        <>
          {before && <Link href={base} className="mb-2 inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
          <ul className="grid gap-4">
            {feed.rows.map((p) => <li key={p.id}><PostCard post={p} now={now} rich={rich.get(p.id)} /></li>)}
          </ul>
          {feed.rows.length >= L.social_feed_page_size && last && (
            <Link href={`${base}${base.includes("?") ? "&" : "?"}before=${encodeURIComponent(last.created_at)}`}
              className="mt-4 inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft">
              Show older posts
            </Link>
          )}
        </>
      )}
    </div>
  );
}

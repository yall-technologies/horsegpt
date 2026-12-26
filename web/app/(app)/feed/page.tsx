import Link from "next/link";
import type { Metadata } from "next";
import { FEED_PAGE, listFeed } from "@/lib/data/social";
import { ButtonLink, EmptyState, PageHeader, Tabs } from "@core/ui";
import { FirstFeed } from "@/components/social/first-feed";
import { PostCard } from "@/components/social/post-card";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Feed" };

export default async function FeedPage({ searchParams }: { searchParams: Promise<{ show?: string; before?: string }> }) {
  const sp = await searchParams;
  const scope = sp.show === "everyone" ? "everyone" : "following";
  const before = sp.before && !Number.isNaN(Date.parse(sp.before)) ? sp.before : null;
  const feed = await listFeed(scope, before);
  const now = new Date();
  const base = scope === "everyone" ? "/feed?show=everyone" : "/feed";
  const last = feed.rows.at(-1);
  return (
    <div className="mx-auto grid max-w-[680px] gap-1">
      <PageHeader title="Feed" sub="Rides, results, horses and barn news from who you follow."
        action={<ButtonLink href="/feed/new" variant="primary" icon="plus" className="max-md:hidden">New post</ButtonLink>} />
      <ButtonLink href="/feed/new" variant="primary" icon="plus" className="mb-2 w-full md:hidden">New post</ButtonLink>
      <Link href="/people" className="mb-2 inline-flex min-h-12 items-center gap-1 justify-self-start font-semibold underline">Find people to follow</Link>
      <Tabs label="Which posts" current={scope} items={[
        { key: "following", label: "Following", href: "/feed" },
        { key: "everyone", label: "Everyone", href: "/feed?show=everyone" },
      ]} />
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
          <>
            <EmptyState icon="newsfeed" title="Make this feed yours"
              body="Follow riders, farms, horses and events to see their posts here. Or share your first ride or result."
              action={{ label: "Find people and farms to follow", href: "/profiles" }}>
              <Link href="/feed/new" className="inline-flex min-h-12 items-center font-semibold">Write your first post</Link>
            </EmptyState>
            <FirstFeed now={now} />
          </>
        ) : (
          <EmptyState icon="newsfeed" title="No posts yet" body="When members share a post with everyone on HorseGPT, it shows here." action={{ label: "Write a post", href: "/feed/new" }} />
        )
      ) : (
        <>
          {before && <Link href={base} className="mb-2 inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
          <ul className="grid gap-4">
            {feed.rows.map((p) => <li key={p.id}><PostCard post={p} now={now} /></li>)}
          </ul>
          {feed.rows.length >= FEED_PAGE && last && (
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

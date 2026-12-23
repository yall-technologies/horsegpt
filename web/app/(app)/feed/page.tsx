import Link from "next/link";
import type { Metadata } from "next";
import { FEED_PAGE, listFeed } from "@/lib/data/social";
import { ButtonLink, EmptyState, Icon, PageHeader, Tabs } from "@core/ui";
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
    <div className="mx-auto grid max-w-[620px]">
      <PageHeader title="Feed" action={<ButtonLink href="/people" size="sm" icon="invite">Find people</ButtonLink>} />
      <Link href="/feed/new" aria-label="New post: What happened at the barn?"
        className="mb-1 flex min-h-14 items-center gap-3 rounded-full bg-card px-4 text-[16px] text-muted no-underline hover:text-ink">
        <span className="min-w-0 flex-1 truncate">What happened at the barn?</span><Icon name="photo" size={22} />
      </Link>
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
          <EmptyState icon="newsfeed" title="Nothing here yet"
            body="Follow riders, farms and events to fill your feed."
            action={{ label: "Find people to follow", href: "/people" }}>
            <Link href="/feed/new" className="inline-flex min-h-12 items-center font-semibold">Write your first post</Link>
          </EmptyState>
        ) : (
          <EmptyState icon="newsfeed" title="No posts yet" body="When members share a post with everyone on HorseGPT, it shows here." action={{ label: "Write a post", href: "/feed/new" }} />
        )
      ) : (
        <>
          {before && <Link href={base} className="mb-2 inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
          <ul className="-mx-4 grid divide-y divide-line overflow-hidden bg-card md:mx-0 md:rounded-[16px]">
            {feed.rows.map((p) => <li key={p.id}><PostCard post={p} now={now} /></li>)}
          </ul>
          {feed.rows.length >= FEED_PAGE && last && (
            <Link href={`${base}${base.includes("?") ? "&" : "?"}before=${encodeURIComponent(last.created_at)}`}
              className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-soft font-semibold text-ink no-underline hover:bg-line">
              Show older posts
            </Link>
          )}
        </>
      )}
    </div>
  );
}

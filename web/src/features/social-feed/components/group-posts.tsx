import type { ReactNode } from "react";
import { FEED_PAGE, listPosts } from "@/lib/data/social";
import type { FeedPost } from "@/lib/social-card";
import { EmptyState } from "@core/ui/empty-state";
import { LoadFailed } from "@/components/social/states";
import { nextPage } from "../domain/paging";
import { mergeByDate } from "../domain/merge";
import { PostCard } from "./post-card";
import Link from "next/link";
import { SeenPosts } from "./seen-posts";

type Older = { id: string; created_at: string; card: ReactNode };
const MORE = "inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft";

/** A group's posts: pinned first, then by date, with the ones from before this version of the feed in their place. */
export async function GroupPosts({ group, slug, before, older }: { group: string; slug: string; before: string | null; older: Older[] }) {
  const list = await listPosts({ tab: "group", ref: group, before }), base = `/groups/${slug}`, now = new Date();
  if (list.state !== "ok") return <LoadFailed what="the posts" href={base} />;
  const pinned = list.rows.filter((p) => p.pinned), rest = list.rows.filter((p) => !p.pinned);
  const shown = mergeByDate<FeedPost, Older>(rest, older).slice(0, FEED_PAGE);
  if (!pinned.length && !shown.length) return before
    ? <EmptyState icon="newsfeed" title="No older posts" body="You've seen everything." action={{ label: "Back to the newest", href: base }} />
    : <EmptyState icon="newsfeed" title="No posts yet" body="Say hello, share a ride, or ask when the next practice is." />;
  const next = nextPage(base, { before, skip: 0 }, rest.length + older.length, FEED_PAGE, false, shown.at(-1)?.created_at);
  return (
    <>
      {before && <Link href={base} className="inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
      <SeenPosts>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">
          {[...pinned, ...shown].map((p) => <li key={p.id}>{"card" in p ? p.card : <PostCard post={p} now={now} />}</li>)}
        </ul>
      </SeenPosts>
      {next && <Link href={next} className={MORE}>Show older posts</Link>}
    </>
  );
}

/** Posts waiting for a group admin's yes; a member sees their own. */
export async function WaitingPosts({ group, slug }: { group: string; slug: string }) {
  const list = await listPosts({ tab: "waiting", ref: group });
  if (list.state !== "ok") return <LoadFailed what="the posts" href={`/groups/${slug}?show=waiting`} />;
  if (!list.rows.length) return <EmptyState icon="check" title="Nothing is waiting" body="Posts that need a look show here." />;
  return <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{list.rows.map((p) => <li key={p.id}><PostCard post={p} now={new Date()} /></li>)}</ul>;
}

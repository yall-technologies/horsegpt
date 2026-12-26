import { Fragment } from "react";
import Link from "next/link";
import type { FeedPost } from "@/lib/social-card";
import { Icon } from "@core/ui/icons";
import { PostCard } from "./post-card";
import { SeenPosts } from "./seen-posts";

const MORE = "inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold text-ink no-underline hover:bg-soft";

/** Posts in order. With catchUp, a line shows where the new ones end and the ones already seen begin. */
export function PostList({ posts, now, next, first, catchUp }: { posts: FeedPost[]; now: Date; next: string | null; first?: string; catchUp?: boolean }) {
  const seenAt = catchUp ? posts.findIndex((p) => p.seen && !p.mine) : -1;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {first && <Link href={first} className="inline-flex min-h-12 items-center font-semibold">Back to the newest posts</Link>}
      <SeenPosts>
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {posts.map((p, i) => (
            <Fragment key={p.id}>
              {i === seenAt && i > 0 && <li role="note" className="flex items-center justify-center gap-2 py-2 text-center font-semibold text-muted"><Icon name="check" size={18} />You&rsquo;re caught up. You&rsquo;ve seen the posts below.</li>}
              <li><PostCard post={p} now={now} /></li>
            </Fragment>
          ))}
        </ul>
      </SeenPosts>
      {next && <Link href={next} className={MORE}>Show older posts</Link>}
    </div>
  );
}

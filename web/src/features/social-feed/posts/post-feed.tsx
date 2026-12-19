import Link from "next/link";
import { richFor } from "./rich-data";
import { PostCard } from "./post-card";
import type { FeedPost } from "../feed/social-data";

// A list of posts with an "older" link, for pages that show one slice of the feed (tags, hubs, search).
export async function PostFeed({ posts, base, pageSize }: { posts: FeedPost[]; base: string; pageSize: number }) {
  const rich = await richFor(posts.map((p) => p.id));
  const now = new Date();
  const last = posts.at(-1);
  return (
    <>
      <ul className="grid gap-3">{posts.map((p) => <li key={p.id}><PostCard post={p} now={now} rich={rich.get(p.id)} /></li>)}</ul>
      {posts.length >= pageSize && last && (
        <Link href={`${base}${base.includes("?") ? "&" : "?"}before=${encodeURIComponent(last.created_at)}`}
          className="mt-2 inline-flex min-h-12 items-center justify-center rounded-[12px] border-[1.5px] border-line font-semibold">Show older posts</Link>
      )}
    </>
  );
}

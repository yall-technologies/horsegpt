import Link from "next/link";
import type { ReactNode } from "react";
import { LoadFailed } from "@/components/social/states";
import { getPost } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { EmptyState } from "@core/ui/empty-state";
import { CommentsSection } from "./comments-section";
import { FeedFrame } from "./feed-frame";
import { PostCard } from "./post-card";
import { SeenPosts } from "./seen-posts";

const Gone = ({ notOn }: { notOn?: boolean }) => (notOn
  ? <EmptyState icon="newsfeed" title="Posts aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to the feed", href: "/feed" }} />
  : <EmptyState icon="eyeOff" title="This post isn't here" body="It was deleted, hidden by an admin, or shared with people you're not in." action={{ label: "Back to the feed", href: "/feed" }} />);

type Props = { id: string; q: { report?: string; c?: string; sort?: string }; children?: ReactNode };
/** One post with its comments. children = a line another app adds, such as the run a video shows. */
export async function PostPage({ id, q, children }: Props) {
  if (!isUuid(id)) return <FeedFrame><Gone /></FeedFrame>;
  const found = await getPost(id);
  const post = found.rows[0];
  if (found.state === "error") return <FeedFrame><LoadFailed what="this post" href={`/feed/${id}`} /></FeedFrame>;
  if (!post) return <FeedFrame><Gone notOn={found.state === "missing"} /></FeedFrame>;
  const now = new Date();
  return (
    <FeedFrame back={post.group ? { href: `/groups/${post.group.slug}`, label: post.group.name } : undefined}>
      <SeenPosts><PostCard post={post} now={now} full reportOpen={q.report === "1"} /></SeenPosts>
      {children}
      {post.mine && post.kind === "story" && <p><Link href={`/feed/stories/${post.author_id}`} className="font-semibold">Open it as a story</Link></p>}
      {post.state === "live" && <CommentsSection post={post} now={now} q={q} />}
    </FeedFrame>
  );
}

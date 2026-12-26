import Link from "next/link";
import type { ReactNode } from "react";
import { LoadFailed } from "@/components/social/states";
import { getPost } from "@/lib/data/social";
import { isUuid } from "@/lib/social-core";
import { buttonClass } from "@core/ui/button";
import { EmptyState } from "@core/ui/empty-state";
import { postPart } from "../actions/post-part";
import { CommentsSection } from "./comments-section";
import { moreSwitches } from "../data/more-switches";
import { FeedFrame } from "./feed-frame";
import { HelpOnPost } from "./help-on-post";
import { NoteBox } from "./note-box";
import { PostCard } from "./post-card";
import { QuickForm } from "./quick-form";
import { SeenPosts } from "./seen-posts";

const Gone = ({ notOn }: { notOn?: boolean }) => (notOn
  ? <EmptyState icon="newsfeed" title="Posts aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to the feed", href: "/feed" }} />
  : <EmptyState icon="eyeOff" title="This post isn't here" body="It was deleted, hidden by an admin, or shared with people you're not in." action={{ label: "Back to the feed", href: "/feed" }} />);

type Props = { id: string; q: { report?: string; c?: string; sort?: string; only?: string }; children?: ReactNode };
/** One post with its comments. children = a line another app adds, such as the run a video shows. */
export async function PostPage({ id, q, children }: Props) {
  if (!isUuid(id)) return <FeedFrame><Gone /></FeedFrame>;
  const found = await getPost(id);
  const post = found.rows[0];
  if (found.state === "error") return <FeedFrame><LoadFailed what="this post" href={`/feed/${id}`} /></FeedFrame>;
  if (!post) return <FeedFrame><Gone notOn={found.state === "missing"} /></FeedFrame>;
  const now = new Date(), on = await moreSwitches();
  return (
    <FeedFrame back={post.group ? { href: `/groups/${post.group.slug}`, label: post.group.name } : undefined}>
      <SeenPosts><PostCard post={post} now={now} full reportOpen={q.report === "1"} /></SeenPosts>
      {children}
      {post.more.asked_me && (
        <div className="grid gap-2 rounded-[14px] border border-gold-line bg-gold-soft p-4"><p className="font-semibold">{post.author_name} says you made this together. Show it on your page too?</p>
          <div className="flex gap-2">{(["yes", "no"] as const).map((what) => <QuickForm key={what} action={postPart} hidden={{ post: post.id, what }}><button type="submit" className={buttonClass(what === "yes" ? "primary" : "secondary", "sm")}>{what === "yes" ? "Yes, we did" : "No"}</button></QuickForm>)}</div></div>
      )}
      {on.help && post.state === "live" && <HelpOnPost post={post.id} comments={post.comment_count} words={post.body.length > 0} />}
      {on.notes && post.state === "live" && post.audience === "everyone" && <NoteBox post={post} />}
      {post.mine && post.kind === "story" && <p><Link href={`/feed/stories/${post.author_id}`} className="font-semibold">Open it as a story</Link></p>}
      {post.state === "live" && <CommentsSection post={post} now={now} q={q} />}
    </FeedFrame>
  );
}

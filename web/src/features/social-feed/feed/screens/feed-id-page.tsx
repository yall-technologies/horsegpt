import { socialLimits } from "../../config/limits";
import { richFor } from "../../posts/rich-data";
import { PostTools } from "../../posts/rich-bits";
import Link from "next/link";
import { PostKeepPanel } from "../../keep/post-notes";
import type { Metadata } from "next";
import { getPost, listComments } from "../social-data";
import { LoadFailed } from "../../posts/states";
import { isUuid } from "../../domain/social-core";
import { EmptyState, Icon } from "@core/ui";
import { PostCard } from "../../posts/post-card";
import { CommentList } from "../../comments/comment-list";
import { ReplyForm } from "../../comments/comment-bits";
import { CommentsSwitch } from "../../comments/comments-switch";
import { commentsOff, extrasFor } from "../../comments/comment-data";
import { commentActors, managedPages } from "../../pageplus/page-plus-data";
import { countPostView } from "../../insights/insight-data";

export const feedIdMetadata: Metadata = { title: "Post" };

export async function FeedIdScreen({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ report?: string; c?: string }> }) {
  const L = await socialLimits();
  const { id } = await params;
  const sp = await searchParams;
  const back = <Link href="/feed" className="mb-2 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[680px]">{back}<Gone /></div>;
  const limit = Math.min(L.social_comments_max, Math.max(L.social_comments_page_size, Number(sp.c) || L.social_comments_page_size));
  const [post, comments] = await Promise.all([getPost(id), listComments(id, limit)]);
  const p = post.rows[0];
  if (post.state === "error") return <div className="mx-auto max-w-[680px]">{back}<LoadFailed what="this post" href={`/feed/${id}`} /></div>;
  if (!p) return <div className="mx-auto max-w-[680px]">{back}<Gone notOn={post.state === "missing"} /></div>;
  const now = new Date();
  const [rich, extras, off, actors, pages] = await Promise.all([richFor([p.id]), extrasFor(p.id), commentsOff(p.id), commentActors(p.id), managedPages()]);
  const r = rich.get(p.id);
  if (!p.mine) await countPostView(p.id);
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>{back}</div>
      <PostCard post={p} now={now} full reportOpen={sp.report === "1"} rich={r} />
      <PostKeepPanel postId={p.id} mine={p.mine} publicPost={p.audience === "everyone"} />
      {p.mine && <PostTools postId={p.id} state={r?.pinned ? "pinned" : r?.status === "draft" ? "draft" : r?.status === "archived" ? "archived" : "live"} />}
      <section id="comments" aria-labelledby="comments-h" className="grid gap-3">
        <h2 id="comments-h">Comments{p.comment_count > 0 ? ` (${p.comment_count})` : ""}</h2>
        {comments.state === "error" ? (
          <LoadFailed what="the comments" href={`/feed/${id}#comments`} />
        ) : comments.rows.length === 0 ? (
          <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-muted">No comments yet. Be the first to say something.</p>
        ) : (
          <CommentList postId={p.id} rows={comments.rows} extras={extras} now={now} max={L.social_comment_max_chars} open={!off || p.mine} actors={actors} />
        )}
        {comments.rows.length >= limit && (
          <Link href={`/feed/${id}?c=${limit + L.social_comments_page_size}#comments`} className="inline-flex min-h-12 items-center font-semibold">Show more comments</Link>
        )}
        {p.mine && <CommentsSwitch postId={p.id} off={off} />}
        {off && !p.mine && <p className="text-muted">The poster turned comments off.</p>}
        {comments.state !== "missing" && !p.hidden && (!off || p.mine) && <ReplyForm postId={p.id} max={L.social_comment_max_chars} label="Write a comment" pages={pages} />}
      </section>
    </div>
  );
}

function Gone({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="newsfeed" title="Posts aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to the feed", href: "/feed" }} />
    : <EmptyState icon="eyeOff" title="This post isn't here" body="It was deleted, hidden by an admin, or shared with people you're not in." action={{ label: "Back to the feed", href: "/feed" }} />;
}

import Link from "next/link";
import type { Metadata } from "next";
import { getPost, listComments } from "@/lib/data/social";
import { deleteCommentAction, deletePostAction } from "@/lib/data/social-actions";
import { initials, isUuid, timeAgo } from "@/lib/social-core";
import { Avatar, EmptyState, Icon } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { PostCard, RichText } from "@/components/social/post-card";
import { CommentForm } from "@/components/social/composers";
import { ReportSheet } from "@/components/social/report-sheet";
import { AppealForm } from "@/components/social/appeal-form";
import { MutedFold, REASON_LABEL } from "@features/trust-safety";
import { myMutes } from "@features/trust-safety/server";
import { MuteButton } from "@/components/social/toggle-forms";
import { LoadFailed } from "@/components/social/states";

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ report?: string; c?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const back = <Link href="/feed" className="mb-2 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Feed</Link>;
  if (!isUuid(id)) return <div className="mx-auto max-w-[680px]">{back}<Gone /></div>;
  const limit = Math.min(200, Math.max(20, Number(sp.c) || 20));
  const [post, comments, isMuted] = await Promise.all([getPost(id), listComments(id, limit), myMutes()]);
  const p = post.rows[0];
  if (post.state === "error") return <div className="mx-auto max-w-[680px]">{back}<LoadFailed what="this post" href={`/feed/${id}`} /></div>;
  if (!p) return <div className="mx-auto max-w-[680px]">{back}<Gone notOn={post.state === "missing"} /></div>;
  const now = new Date();
  return (
    <div className="mx-auto grid max-w-[680px] gap-4">
      <div>{back}</div>
      <PostCard post={p} now={now} full reportOpen={sp.report === "1"} />
      {p.mine && (
        <form action={deletePostAction} className="-mt-1">
          <input type="hidden" name="post" value={p.id} />
          <ConfirmButton label="Delete this post" confirmLabel="Tap again to delete the post" />
        </form>
      )}
      <section id="comments" aria-labelledby="comments-h" className="grid gap-3">
        <h2 id="comments-h">Comments{p.comment_count > 0 ? ` (${p.comment_count})` : ""}</h2>
        {comments.state === "error" ? (
          <LoadFailed what="the comments" href={`/feed/${id}#comments`} />
        ) : comments.rows.length === 0 ? (
          <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-muted">No comments yet. Be the first to say something.</p>
        ) : (
          <ul className="grid gap-2">
            {comments.rows.map((c) => (
              <li key={c.id} id={`c-${c.id}`}><MutedFold on={isMuted("member", c.author_id)} name={c.author_name}><div className="flex gap-3 rounded-[14px] border border-line bg-card p-3.5">
                <Avatar initials={initials(c.author_name)} size={36} />
                <div className="grid min-w-0 flex-1 gap-1">
                  <p className="text-[15px]">
                    {c.author_handle ? <Link href={`/members/${c.author_handle}`} className="font-semibold text-ink">{c.author_name}</Link> : <strong>{c.author_name}</strong>}
                    <span className="text-muted"> · <time dateTime={c.created_at}>{timeAgo(c.created_at, now)}</time></span>
                  </p>
                  <RichText text={c.body} />
                  {c.hidden && (c.mine ? (
                    <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
                      <p><strong>Hidden: only you can see this comment.</strong> Rule it broke: {REASON_LABEL[c.hidden_reason ?? "other"] ?? "Something else"}.</p>
                      <AppealForm kind="comment" id={c.id} reason={c.hidden_reason ?? "other"} />
                    </div>
                  ) : <p className="text-[14.5px] text-muted">Hidden from members by an admin.</p>)}
                  <div className="flex flex-wrap gap-1">
                    {c.mine ? (
                      <form action={deleteCommentAction}>
                        <input type="hidden" name="comment" value={c.id} /><input type="hidden" name="post" value={p.id} />
                        <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className="inline-flex min-h-12 items-center rounded-[12px] px-3 font-semibold text-error hover:bg-error-soft" />
                      </form>
                    ) : (
                      <>
                        <ReportSheet kind="comment" id={c.id} what="this comment" compact />
                        <MuteButton kind="member" id={c.author_id} muted={isMuted("member", c.author_id)} back={`/feed/${p.id}`} />
                      </>
                    )}
                  </div>
                </div>
              </div></MutedFold></li>
            ))}
          </ul>
        )}
        {comments.rows.length >= limit && (
          <Link href={`/feed/${id}?c=${limit + 20}#comments`} className="inline-flex min-h-12 items-center font-semibold">Show more comments</Link>
        )}
        {comments.state !== "missing" && !p.hidden && <CommentForm postId={p.id} />}
      </section>
    </div>
  );
}

function Gone({ notOn }: { notOn?: boolean }) {
  return notOn
    ? <EmptyState icon="newsfeed" title="Posts aren't switched on yet" body="Nothing was lost. Try again later." action={{ label: "Back to the feed", href: "/feed" }} />
    : <EmptyState icon="eyeOff" title="This post isn't here" body="It was deleted, hidden by an admin, or shared with people you're not in." action={{ label: "Back to the feed", href: "/feed" }} />;
}

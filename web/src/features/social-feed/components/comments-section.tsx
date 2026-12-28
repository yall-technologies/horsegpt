import Link from "next/link";
import { LoadFailed } from "@/components/social/states";
import type { FeedPost } from "@/lib/social-card";
import { liveNumbers } from "@core/policy/live";
import { cx } from "@core/ui/cx";
import { myMutes } from "@features/trust-safety/server";
import { isQuestion } from "../domain/live";
import { listComments, type CommentSort } from "../data/comments";
import { CommentForm } from "./comment-form";
import { CommentRow } from "./comment-row";

const STEP = 20;
const MOST = 500;
const SORTS: { key: CommentSort; label: string }[] = [{ key: "oldest", label: "Oldest first" }, { key: "newest", label: "Newest first" }, { key: "top", label: "Most liked" }];
const CLOSED: Record<string, string> = {
  nobody: "Comments are turned off for this post.", followers: "Only people who follow them can comment.", friends: "Only their friends can comment.", everyone: "You can't comment on this post.",
};

/** The comments under a post: sorting, replies, likes, and a box to write one when this member may. */
export async function CommentsSection({ post, now, q }: { post: FeedPost; now: Date; q: { c?: string; sort?: string; only?: string } }) {
  const sort = SORTS.find((s) => s.key === q.sort)?.key ?? (post.more.live?.state === "live" ? "newest" : "oldest");
  const limit = Math.min(MOST, Math.max(STEP, Number(q.c) || STEP));
  const [list, { comment_length: max }, isMuted] = await Promise.all([listComments(post.id, sort, limit), liveNumbers(["comment_length"]), myMutes()]);
  const at = (s: CommentSort, c = limit) => `/feed/${post.id}?sort=${s}&c=${c}#comments`;
  const asks = post.more.live?.questions === true, only = asks && q.only === "questions", rows = only ? list.rows.filter((c) => isQuestion(c.body)) : list.rows;
  const setting = { postId: post.id, myPost: post.mine, helps: post.more.live?.helps === true, canReply: post.can_comment, max, now, isMuted };
  return (
    <section id="comments" aria-labelledby="comments-h" className="grid gap-3">
      <h2 id="comments-h">{post.more.live ? "Live chat" : "Comments"}{post.comment_count > 0 ? ` (${post.comment_count})` : ""}</h2>
      {asks && list.rows.length > 0 && <Link href={only ? at(sort) : `/feed/${post.id}?sort=${sort}&only=questions#comments`} aria-current={only ? "true" : undefined} className="inline-flex min-h-12 items-center font-semibold">{only ? "Show everything" : `Only questions (${list.rows.filter((c) => isQuestion(c.body)).length})`}</Link>}
      {list.state !== "ok" ? <LoadFailed what="the comments" href={`/feed/${post.id}#comments`} /> : list.rows.length === 0 ? (
        post.can_comment && <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-muted">No comments yet. Be the first to say something.</p>
      ) : (
        <>
          {list.rows.length > 1 && (
            <nav aria-label="Order of comments" className="flex flex-wrap gap-1.5">
              {SORTS.map((s) => <Link key={s.key} href={at(s.key)} aria-current={s.key === sort ? "true" : undefined} className={cx("inline-flex min-h-12 items-center rounded-full border px-4 text-[15px] font-semibold text-ink no-underline", s.key === sort ? "border-ink bg-soft" : "border-line bg-card")}>{s.label}</Link>)}
            </nav>
          )}
          <ul className="grid gap-2">{rows.map((c) => <CommentRow key={c.id} c={c} s={setting} />)}</ul>
        </>
      )}
      {list.rows.length >= limit && <Link href={at(sort, limit + STEP)} className="inline-flex min-h-12 items-center font-semibold">Show more comments</Link>}
      {post.can_comment ? <CommentForm postId={post.id} max={max} /> : !post.hidden && <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-muted">{CLOSED[post.who_comments]}</p>}
    </section>
  );
}

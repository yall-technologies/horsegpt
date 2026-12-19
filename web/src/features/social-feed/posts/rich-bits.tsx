"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button, cx } from "@core/ui";
import { answerInviteAction, postToolAction, voteAction, type RichState } from "./rich-actions";
import type { Rich } from "./rich-data";
import { CreatorBar } from "../creator/creator-bar";
import { KeepBar } from "../keep/keep-bar";

function Said({ s }: { s: RichState }) {
  return s.error ? <p role="alert" className="basis-full text-[14.5px] text-error">{s.error}</p> : null;
}

function PollBlock({ postId, poll }: { postId: string; poll: NonNullable<Rich["poll"]> }) {
  const [s, action, pending] = useActionState<RichState, FormData>(voteAction, {});
  const total = poll.results.reduce((n, r) => n + r.votes, 0);
  const closed = poll.closes_at !== null && new Date(poll.closes_at) < new Date();
  return (
    <fieldset className="grid gap-2 rounded-[14px] border border-line p-3">
      <legend className="px-1 font-semibold">{poll.question}</legend>
      {poll.options.map((o, i) => {
        const r = poll.results[i];
        const pct = total ? Math.round(((r?.votes ?? 0) / total) * 100) : 0;
        return (
          <form key={o} action={action}>
            <input type="hidden" name="post" value={postId} /><input type="hidden" name="option" value={i} /><input type="hidden" name="on" value={r?.mine ? "0" : "1"} />
            <button type="submit" disabled={pending || closed} aria-pressed={r?.mine ?? false}
              className={cx("relative grid min-h-12 w-full overflow-hidden rounded-[12px] border-[1.5px] px-3 text-left", r?.mine ? "border-teal" : "border-line")}>
              <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-soft" style={{ width: `${pct}%` }} />
              <span className="relative flex justify-between gap-2"><span>{o}</span><span className="text-muted">{pct}%</span></span>
            </button>
          </form>
        );
      })}
      <p className="text-[14px] text-muted">{total} {total === 1 ? "vote" : "votes"}{closed ? " · closed" : poll.multi ? " · pick any" : ""}</p>
      <Said s={s} />
    </fieldset>
  );
}

// Polls, the quoted post, co-authors and the pin mark, under a post's text.
export function RichBlock({ postId, rich }: { postId: string; rich: Rich }) {
  return (
    <div className="grid gap-2">
      {rich.pinned && <p className="text-[14px] font-semibold text-muted">Pinned</p>}
      {rich.actor && <p className="text-[14.5px]">Posted as <Link href={`/profiles/${rich.actor.page_slug ?? ""}`} className="font-semibold">{rich.actor.page_name}</Link>{rich.actor.verified ? " · Verified page" : ""}</p>}
      {rich.coauthors.length > 0 && <p className="text-[14.5px] text-muted">With {rich.coauthors.join(", ")}</p>}
      {rich.poll && <PollBlock postId={postId} poll={rich.poll} />}
      {rich.quote && (
        <Link href={`/feed/${rich.quote.id}`} className="block rounded-[14px] border border-line p-3 text-ink no-underline">
          <span className="line-clamp-3">{rich.quote.body ?? "A post you can't see"}</span>
        </Link>
      )}
      {rich.creator && <CreatorBar postId={postId} bits={rich.creator} />}
      {rich.keep && <KeepBar postId={postId} bits={rich.keep} />}
    </div>
  );
}

const TOOLS: Record<string, [string, string][]> = {
  live: [["pin", "Pin to my page"], ["archive", "Archive"], ["delete", "Delete"]],
  pinned: [["unpin", "Unpin"], ["archive", "Archive"], ["delete", "Delete"]],
  draft: [["publish", "Post it"], ["delete", "Delete"]],
  archived: [["publish", "Show again"], ["delete", "Delete"]],
  deleted: [["restore", "Restore"]],
};
export function PostTools({ postId, state }: { postId: string; state: keyof typeof TOOLS }) {
  const [s, action, pending] = useActionState<RichState, FormData>(postToolAction, {});
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input type="hidden" name="post" value={postId} />
      {(TOOLS[state] ?? []).map(([v, l]) => <Button key={v} type="submit" name="do" value={v} size="sm" variant={v === "delete" ? "danger" : "secondary"} disabled={pending}>{l}</Button>)}
      {!["deleted", "draft"].includes(state) && <Link href={`/feed/new?quote=${postId}`} className="inline-flex min-h-12 items-center px-2 font-semibold">Repost with a note</Link>}
      {s.done && <p role="status" className="basis-full text-[14.5px] font-semibold text-ok">Done.</p>}
      <Said s={s} />
    </form>
  );
}

export function InviteAnswer({ postId }: { postId: string }) {
  const [s, action, pending] = useActionState<RichState, FormData>(answerInviteAction, {});
  if (s.done) return <p role="status" className="font-semibold text-ok">Answered.</p>;
  return (
    <form action={action} className="flex flex-wrap gap-2">
      <input type="hidden" name="post" value={postId} />
      <Button type="submit" name="yes" value="1" size="sm" variant="primary" disabled={pending}>Join as co-author</Button>
      <Button type="submit" name="yes" value="0" size="sm" disabled={pending}>No thanks</Button>
      <Said s={s} />
    </form>
  );
}

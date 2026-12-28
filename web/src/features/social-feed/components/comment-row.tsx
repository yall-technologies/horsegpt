import Image from "next/image";
import Link from "next/link";
import { AppealForm } from "@/components/social/appeal-form";
import { ReportSheet } from "@/components/social/report-sheet";
import { initials, timeAgo } from "@/lib/social-core";
import { MuteButton } from "@/components/social/toggle-forms";
import { MutedFold, REASON_LABEL } from "@features/trust-safety";
import type { IsMuted } from "@features/trust-safety/server";
import { Avatar } from "@core/ui/avatar";
import { Badge } from "@core/ui/badge";
import { ConfirmButton } from "@core/ui/confirm-button";
import { cx } from "@core/ui/cx";
import { Icon } from "@core/ui/icons";
import { commentDo } from "../actions/comment-do";
import { dropComment } from "../actions/drop-comment";
import { editComment } from "../actions/edit-comment";
import type { Comment } from "../data/comments";
import { CommentForm } from "./comment-form";
import { Disclose } from "./disclose";
import { QuickForm } from "./quick-form";
import { RichText } from "./rich-text";

const SMALL = "inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-[12px] px-3 text-[15px] font-semibold text-ink hover:bg-soft";
const QUOTE_MAX = 160;
const quoted = (c: Comment) => `${c.author_name} wrote: "${c.body.length > QUOTE_MAX ? `${c.body.slice(0, QUOTE_MAX).trimEnd()}…` : c.body}"\n`;
type Setting = { postId: string; myPost: boolean; helps: boolean; canReply: boolean; max: number; now: Date; isMuted: IsMuted };

const Do = ({ id, what, children, pressed }: { id: string; what: string; children: React.ReactNode; pressed?: boolean }) => (
  <QuickForm action={commentDo} hidden={{ comment: id, what }}><button type="submit" aria-pressed={pressed} className={SMALL}>{children}</button></QuickForm>
);

function MyTools({ c, s }: { c: Comment; s: Setting }) {
  return (
    <>
      <Disclose label="Edit" className={SMALL}>
        <QuickForm action={editComment} hidden={{ comment: c.id }}>
          <label htmlFor={`edit-${c.id}`} className="sr-only">Change your comment</label>
          <textarea id={`edit-${c.id}`} name="body" rows={2} maxLength={s.max} required defaultValue={c.body} className="input py-3" />
          <button type="submit" className={cx(SMALL, "justify-self-start border border-line")}>Save the change</button>
        </QuickForm>
      </Disclose>
      <QuickForm action={dropComment} hidden={{ comment: c.id }}>
        <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className={cx(SMALL, "text-error hover:bg-error-soft")} />
      </QuickForm>
    </>
  );
}

/** One comment with what this member can do to it, and its replies under it. */
export function CommentRow({ c, s, reply }: { c: Comment; s: Setting; reply?: boolean }) {
  const muted = s.isMuted("member", c.author);
  return (
    <li id={`c-${c.id}`}><MutedFold on={muted} name={c.author_name}><div className={cx("flex gap-3", !reply && "rounded-[14px] border border-line bg-card p-3.5")}>
      <Avatar initials={initials(c.author_name)} size={36} />
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-1">
        <p className="flex flex-wrap items-center gap-x-1.5 text-[15px]">
          {c.author_handle ? <Link href={`/members/${c.author_handle}`} className="font-semibold text-ink">{c.author_name}</Link> : <strong>{c.author_name}</strong>}
          {c.poster && <Badge>Wrote the post</Badge>}{c.pinned && <Badge><Icon name="pin" size={13} />Pinned</Badge>}
          <span className="text-muted">· <time dateTime={c.created_at}>{timeAgo(c.created_at, s.now)}</time>{c.edited && " · Edited"}</span>
        </p>
        <RichText text={c.body} />
        {c.voice_url && <audio src={c.voice_url} controls preload="metadata" className="w-full" aria-label={`Voice note from ${c.author_name}`} />}
        {c.photo_url && <Image src={c.photo_url} alt={`Photo from ${c.author_name}`} width={320} height={240} unoptimized className="h-auto max-h-80 w-auto max-w-full rounded-[12px] border border-line" />}
        {c.photo && !c.photo_url && !c.voice_url && <p className="text-[14.5px] text-muted">What was added can&rsquo;t be shown right now.</p>}
        {c.tucked && <p className="text-[14.5px] text-muted">{c.mine ? "Only you and the poster see this comment." : "Only you and they see this comment."}</p>}
        {c.poster_likes && !c.poster && <p className="flex items-center gap-1.5 text-[14.5px] text-muted"><Icon name="heart" size={15} />Liked by whoever wrote the post</p>}
        {c.hidden && (c.mine ? (
          <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
            <p><strong>Hidden: only you can see this comment.</strong> Rule it broke: {REASON_LABEL[c.hidden_reason ?? "other"] ?? "Something else"}.</p>
            <AppealForm kind="comment" id={c.id} reason={c.hidden_reason ?? "other"} />
          </div>
        ) : <p className="text-[14.5px] text-muted">Hidden from members by an admin.</p>)}
        <div className="-ml-3 flex flex-wrap items-start gap-x-1">
          <Do id={c.id} what={c.i_like ? "unlike" : "like"} pressed={c.i_like}><Icon name={c.i_like ? "check" : "heart"} size={16} />Like{c.likes > 0 && <span className="num text-muted">{c.likes}</span>}</Do>
          {s.canReply && (
            <Disclose label="Reply" className={SMALL}><CommentForm postId={s.postId} max={s.max} parent={{ id: c.id, name: c.author_name }} /></Disclose>
          )}
          {s.canReply && !reply && <Disclose label="Quote" className={SMALL}><CommentForm postId={s.postId} max={s.max} quote={quoted(c)} /></Disclose>}
          {s.myPost && !reply && <Do id={c.id} what={c.pinned ? "unpin" : "pin"}>{c.pinned ? "Unpin" : "Pin"}</Do>}
          {s.myPost && !c.mine && <Do id={c.id} what={c.tucked ? "untuck" : "tuck"}>{c.tucked ? "Show to everyone" : "Hide from others"}</Do>}
          {!s.myPost && s.helps && !c.mine && !c.poster && <Do id={c.id} what="tuck">Hide from others</Do>}
          {c.mine ? <MyTools c={c} s={s} /> : <><ReportSheet kind="comment" id={c.id} what="this comment" compact /><MuteButton kind="member" id={c.author} muted={muted} back={`/feed/${s.postId}`} /></>}
        </div>
        {c.replies.length > 0 && <ul className="mt-2 grid gap-3 border-l-2 border-line pl-3">{c.replies.map((r) => <CommentRow key={r.id} c={r} s={s} reply />)}</ul>}
      </div>
    </div></MutedFold></li>
  );
}

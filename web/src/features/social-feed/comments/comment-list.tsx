import Link from "next/link";
import { Avatar, Photo } from "@core/ui";
import { ConfirmButton } from "@core/ui/confirm-button";
import { REASON_LABEL } from "@features/trust-safety";
import { REACTIONS, initials, timeAgo } from "../domain/social-core";
import { deleteCommentAction } from "../posts/social-actions";
import { RichText } from "../posts/post-card";
import { ReportSheet } from "../posts/report-sheet";
import { AppealForm } from "../posts/appeal-form";
import type { Comment } from "../feed/social-data";
import { commentToolAction } from "./comment-actions";
import { EditForm, ReplyForm } from "./comment-bits";
import type { CommentExtra } from "./comment-data";

// The comment list on a post: pinned first, replies under their comment, photo, edited mark, reactions,
// and the poster's pin and the writer's edit. Server-rendered; forms post to server actions.
type Actors = Map<string, { name: string; slug: string | null }>;
type Props = { postId: string; rows: Comment[]; extras: Map<string, CommentExtra>; now: Date; max: number; open: boolean; actors?: Actors };
const tool = "inline-flex min-h-12 items-center rounded-[12px] px-3 font-semibold hover:bg-side";

export function CommentList({ postId, rows, extras, now, max, open, actors = new Map() }: Props) {
  const top = rows.filter((c) => !extras.get(c.id)?.parent_id || !rows.some((r) => r.id === extras.get(c.id)?.parent_id));
  const kids = (id: string) => rows.filter((c) => extras.get(c.id)?.parent_id === id);
  return (
    <ul className="grid gap-2">
      {top.map((c) => (
        <li key={c.id} className="grid gap-2">
          <One c={c} x={extras.get(c.id)} as={actors.get(c.id)} {...{ postId, now, max, open }} />
          {kids(c.id).length > 0 && (
            <ul className="ml-8 grid gap-2 border-l-2 border-line pl-3">
              {kids(c.id).map((k) => <li key={k.id}><One c={k} x={extras.get(k.id)} as={actors.get(k.id)} reply {...{ postId, now, max, open }} /></li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function One({ c, x, as, postId, now, max, open, reply }: { c: Comment; x?: CommentExtra; as?: { name: string; slug: string | null } | undefined; postId: string; now: Date; max: number; open: boolean; reply?: boolean }) {
  return (
    <div id={`c-${c.id}`} className="flex gap-3 rounded-[14px] border border-line bg-card p-3.5">
      <Avatar initials={initials(c.author_name)} size={36} />
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="text-[15px]">
          {c.author_handle ? <Link href={`/members/${c.author_handle}`} className="font-semibold text-ink">{c.author_name}</Link> : <strong>{c.author_name}</strong>}
          {as && <> as <Link href={`/profiles/${as.slug ?? ""}`} className="font-semibold">{as.name}</Link></>}
          <span className="text-muted"> · <time dateTime={c.created_at}>{timeAgo(c.created_at, now)}</time>{x?.edited ? " · Edited" : ""}{x?.pinned ? " · Pinned by the poster" : ""}</span>
        </p>
        <RichText text={c.body} />
        {x?.photo && <Photo src={x.photo} alt="Photo in a comment" className="max-h-80 w-auto rounded-[12px] border border-line" />}
        {x?.filtered && <p className="text-[14.5px] text-muted">Held by the poster&apos;s hidden words. Only you and the poster see it.</p>}
        {c.hidden && (c.mine ? (
          <div className="grid gap-2 rounded-[12px] border border-gold-line bg-gold-soft p-3 text-[15px]">
            <p><strong>Hidden: only you can see this comment.</strong> Rule it broke: {REASON_LABEL[c.hidden_reason ?? "other"] ?? "Something else"}.</p>
            <AppealForm kind="comment" id={c.id} reason={c.hidden_reason ?? "other"} />
          </div>
        ) : <p className="text-[14.5px] text-muted">Hidden from members by an admin.</p>)}
        <div className="flex flex-wrap items-start gap-1">
          {REACTIONS.map((r) => {
            const on = x?.my_reaction === r.value;
            const n = x?.reactions[r.value] ?? 0;
            return (
              <form key={r.value} action={commentToolAction}>
                <input type="hidden" name="post" value={postId} /><input type="hidden" name="comment" value={c.id} />
                <input type="hidden" name="do" value="react" /><input type="hidden" name="reaction" value={r.value} />
                {on && <input type="hidden" name="off" value="1" />}
                <button type="submit" aria-pressed={on} aria-label={`${r.label} on this comment${n ? `, ${n}` : ""}`} className={`${tool} ${on ? "text-teal" : ""}`}>{r.label}{n ? ` ${n}` : ""}</button>
              </form>
            );
          })}
          {x?.can_pin && !reply && (
            <form action={commentToolAction}>
              <input type="hidden" name="post" value={postId} /><input type="hidden" name="comment" value={c.id} />
              <input type="hidden" name="do" value={x.pinned ? "unpin" : "pin"} />
              <button type="submit" className={tool}>{x.pinned ? "Unpin" : "Pin"}</button>
            </form>
          )}
          {c.mine && <EditForm postId={postId} commentId={c.id} body={c.body} max={max} />}
          {c.mine ? (
            <form action={deleteCommentAction}>
              <input type="hidden" name="comment" value={c.id} /><input type="hidden" name="post" value={postId} />
              <ConfirmButton label="Delete" confirmLabel="Tap again to delete" className="inline-flex min-h-12 items-center rounded-[12px] px-3 font-semibold text-error hover:bg-error-soft" />
            </form>
          ) : <ReportSheet kind="comment" id={c.id} what="this comment" compact />}
        </div>
        {open && !reply && (
          <details>
            <summary className={`${tool} cursor-pointer`}>Reply</summary>
            <ReplyForm postId={postId} parent={c.id} max={max} label={`Reply to ${c.author_name}`} />
          </details>
        )}
      </div>
    </div>
  );
}

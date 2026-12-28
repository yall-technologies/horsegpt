"use client";
import { useId } from "react";
import { useFormStatus } from "react-dom";
import { Badge } from "@core/ui/badge";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { deleteCommentAction } from "../../actions/delete-comment";
import type { Comment } from "../../domain/drawing";
import { clock } from "../../domain/kinds";

type Shared = { logId: string; voiceUrls: Record<string, string>; canDelete: boolean; canComment: boolean; showing: string | null; onShow: (c: Comment) => void; onReply: (c: Comment) => void };

/** Each first comment with everything said under it, in the order of the video. */
export function threads(comments: Comment[]): { top: Comment; replies: Comment[] }[] {
  const byId = new Map(comments.map((c) => [c.id, c]));
  const topOf = (c: Comment) => {
    const seen = new Set<string>();
    let at = c;
    while (at.parentId && !seen.has(at.id)) {
      seen.add(at.id);
      const up = byId.get(at.parentId);
      if (!up) break;
      at = up;
    }
    return at.id;
  };
  const tops = comments.filter((c) => topOf(c) === c.id).sort((a, b) => a.atMs - b.atMs);
  return tops.map((top) => ({ top, replies: comments.filter((c) => c.id !== top.id && topOf(c) === top.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) }));
}

function DeleteButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" size="sm" variant="ghost" icon="trash" aria-label={label} disabled={pending}>{pending ? "Deleting…" : "Delete"}</Button>;
}

function One({ c, logId, voiceUrls, canDelete, canComment, showing, onShow, onReply }: Shared & { c: Comment }) {
  const voice = c.voicePath ? voiceUrls[c.voicePath] : undefined;
  return (
    <div className={`grid gap-1 rounded-[14px] border p-3 ${showing === c.id ? "border-teal bg-teal-soft" : "border-line bg-card"}`}>
      <button type="button" onClick={() => onShow(c)} className="flex min-h-11 items-start gap-2 text-left">
        <span className="shrink-0 rounded-[8px] bg-teal px-2 py-0.5 text-[14px] font-semibold text-white">{clock(c.atMs)}</span>
        <span className="grid min-w-0 gap-0.5">
          <span className="flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
            {c.authorName}
            {c.byRider && <Badge>Rider</Badge>}
            {c.byCoach && <Badge tone="teal">Coach</Badge>}
            {c.drawing && <span>with a drawing</span>}
          </span>
          <span className="long-text">{c.body}</span>
        </span>
      </button>
      {c.voicePath && (voice
        ? <audio controls preload="none" src={voice} className="w-full" aria-label={`Voice note from ${c.authorName}`} />
        : <p className="text-[14px] text-muted">This voice note can&apos;t be played right now. Reload the page to try again.</p>)}
      <div className="flex flex-wrap justify-end gap-2">
        {canComment && <Button size="sm" variant="ghost" onClick={() => onReply(c)} aria-label={`Reply to ${c.mine ? "your comment" : c.authorName} at ${clock(c.atMs)}`}>Reply</Button>}
        {(c.mine || canDelete) && (
          <form action={deleteCommentAction}>
            <input type="hidden" name="id" value={c.id} />
            <input type="hidden" name="log" value={logId} />
            <DeleteButton label={`Delete comment at ${clock(c.atMs)}`} />
          </form>
        )}
      </div>
    </div>
  );
}

export function CommentList({ comments, audienceNote, ...shared }: Shared & { comments: Comment[]; audienceNote: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="grid content-start gap-2">
      <h2 id={id} className="text-[18px]">Comments ({comments.length})</h2>
      {comments.length === 0 ? (
        <p className="rounded-[14px] border border-line bg-side p-4 text-[15px]">
          {shared.canComment ? "No comments yet. Pause the video where something happens and add the first one." : "No comments yet."}
        </p>
      ) : (
        <ol className="grid gap-2">
          {threads(comments).map(({ top, replies }) => (
            <li key={top.id} className="grid gap-2">
              <One c={top} {...shared} />
              {replies.length > 0 && <ol className="ml-4 grid gap-2 border-l-2 border-line pl-2">{replies.map((r) => <li key={r.id}><One c={r} {...shared} /></li>)}</ol>}
            </li>
          ))}
        </ol>
      )}
      <p className="flex items-start gap-2 text-[14px] text-muted"><Icon name="lock" className="mt-0.5 shrink-0" />{audienceNote}</p>
    </section>
  );
}

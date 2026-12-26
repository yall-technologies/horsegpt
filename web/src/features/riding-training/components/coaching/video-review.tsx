"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { addVideoComment } from "../../actions/add-video-comment";
import { removeVideoComment } from "../../actions/remove-video-comment";
import { ConfirmButton } from "@core/ui/confirm-button";
import type { CoachState } from "../../actions/share-ride";
import { Button, Icon, cx } from "@core/ui";
import type { VideoComment } from "../../data/coaching";
import { fmtTime, parseTime } from "./time";
import { COMMENT_CHARS } from "../../config/limits";
import { MS_PER_SECOND } from "@core/config/units";

// Watch the ride with a timeline of comments. Tap a time to jump there; add a comment at the current time.
export function VideoReview({ logId, videoUrl, comments, canComment, title, ownRide }: {
  logId: string; videoUrl: string | null; comments: VideoComment[]; canComment: boolean; title: string; ownRide: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const [s, run, pending] = useActionState<CoachState, FormData>(addVideoComment, {});
  const [at, setAt] = useState("0:00");
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(!videoUrl);
  const ms = parseTime(at);
  useEffect(() => { if (s.done && box.current) box.current.value = ""; }, [s]);
  const seek = (t: number) => {
    const v = video.current;
    if (v && !failed) { v.currentTime = t / MS_PER_SECOND; v.pause(); }
    setAt(fmtTime(t));
  };
  const takeTime = () => setAt(fmtTime((video.current?.currentTime ?? 0) * MS_PER_SECOND));

  return (
    <div className="grid gap-4">
      {failed ? (
        <div role="status" className="grid aspect-video place-items-center rounded-[16px] border border-line bg-soft p-6 text-center text-muted">
          <p>The video couldn&rsquo;t load. Reload the page to try again. You can still read and add comments by time.</p>
        </div>
      ) : (
        <video ref={video} controls playsInline preload="metadata" src={videoUrl ?? undefined} aria-label={`Ride video: ${title}`}
          className="aspect-video w-full rounded-[16px] border border-line bg-ink"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration * MS_PER_SECOND)} onPause={takeTime} onError={() => setFailed(true)} />
      )}
      {duration > 0 && comments.length > 0 && (
        <div aria-hidden="true" className="relative h-3 rounded-full bg-soft">
          {comments.map((c) => (
            <span key={c.id} className={cx("absolute top-0 h-3 w-1.5 rounded-full", c.from_rider ? "bg-gold" : "bg-teal")}
              style={{ left: `${Math.min(100, (c.at_ms / duration) * 100)}%` }} />
          ))}
        </div>
      )}

      <section aria-labelledby="cm-h" className="grid gap-3">
        <h2 id="cm-h" className="text-[18px]">Comments {comments.length > 0 && <span className="font-normal text-muted">({comments.length})</span>}</h2>
        {comments.length === 0 ? (
          <p className="rounded-[14px] border border-line bg-side px-4 py-3 text-[15.5px]">No comments yet. {canComment ? "Pause the video where you want to say something, then write it below." : ""}</p>
        ) : (
          <ol className="grid gap-2">
            {comments.map((c) => (
              <li key={c.id} className="flex gap-3 rounded-[14px] border border-line bg-card px-3 py-3">
                <button type="button" onClick={() => seek(c.at_ms)} aria-label={`Jump to ${fmtTime(c.at_ms)}`}
                  className="inline-flex h-11 min-w-16 shrink-0 items-center justify-center rounded-[10px] border-[1.5px] border-line bg-soft px-2 font-semibold tabular-nums text-ink hover:bg-side">
                  {fmtTime(c.at_ms)}
                </button>
                <div className="grid min-w-0 gap-0.5">
                  <p className="text-[14px] text-muted"><span className="font-semibold text-ink">{c.mine ? "You" : c.author_name ?? "Member"}</span>{c.from_rider ? " · rider" : " · coach"}</p>
                  <p className="whitespace-pre-line long-text">{c.body}</p>
                  {(c.mine || ownRide) && (
                    <form action={removeVideoComment}>
                      <input type="hidden" name="comment" value={c.id} /><input type="hidden" name="log" value={logId} />
                      <ConfirmButton label="Remove" confirmLabel="Tap again to remove" className="btn btn-secondary min-h-12" aria={`Remove the comment at ${fmtTime(c.at_ms)}`} />
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {canComment && (
        <form action={run} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
          <input type="hidden" name="log" value={logId} />
          <input type="hidden" name="at_ms" value={ms ?? 0} />
          {s.error && <p role="alert" className="error-box">{s.error}</p>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="field w-32">
              <label htmlFor="cm-at">At (min:sec)</label>
              <input id="cm-at" value={at} onChange={(e) => setAt(e.target.value)} className="input tabular-nums" inputMode="numeric"
                aria-invalid={ms === null} aria-describedby="cm-at-hint" />
            </div>
            {!failed && <Button type="button" size="sm" icon="clock" onClick={takeTime}>Use the video&rsquo;s time</Button>}
          </div>
          <p id="cm-at-hint" className="hint text-[14px] text-muted">{ms === null ? "Write the time like 1:05." : "Pausing the video fills this in."}</p>
          <div className="field">
            <label htmlFor="cm-body">Comment</label>
            <textarea ref={box} id="cm-body" name="body" rows={3} maxLength={COMMENT_CHARS} required className="input" placeholder="What you see at this moment" />
          </div>
          <Button type="submit" variant="primary" icon="send" disabled={pending || ms === null} className="sm:justify-self-start">
            {pending ? "Adding…" : `Add comment at ${ms === null ? "…" : fmtTime(ms)}`}
          </Button>
          {s.done && <p role="status" className="flex items-center gap-2 text-ok"><Icon name="check" size={18} />{s.done}</p>}
        </form>
      )}
    </div>
  );
}

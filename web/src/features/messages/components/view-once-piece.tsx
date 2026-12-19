"use client";
import { useState } from "react";
import { Icon, Photo, buttonClass } from "@core/ui";
import { viewOnceAction } from "../actions/view-once-action";
import type { ViewOnce } from "../services/protect-extras";

// A View once photo or video: one tap opens it full screen, one time. After closing it, it's gone for this person.
// The sender sees whether it was opened.
export function ViewOncePiece({ messageId, v }: { messageId: string; v: ViewOnce }) {
  const [pieces, setPieces] = useState<{ kind: string; url: string }[] | null>(null);
  const [done, setDone] = useState(v.opened);
  const [error, setError] = useState<string | null>(null);
  const what = v.video ? "video" : "photo";
  if (v.mine) return <p className="text-[14.5px] text-muted">View once {what} · {v.openedCount > 0 ? "Opened" : "Not opened yet"}</p>;
  if (pieces) {
    return (
      <div role="dialog" aria-modal="true" aria-label={`View once ${what}`} className="fixed inset-0 z-50 grid place-items-center gap-3 bg-ink p-4">
        <div className="grid max-h-[85vh] gap-2 overflow-auto">
          {pieces.map((p) => p.kind === "video"
            ? <video key={p.url} src={p.url} controls autoPlay className="max-h-[80vh] max-w-full" />
            : <Photo key={p.url} src={p.url} alt={`View once ${what}`} className="max-h-[80vh] w-auto max-w-full object-contain" />)}
        </div>
        <button type="button" onClick={() => { setPieces(null); setDone(true); }} className={buttonClass("secondary", "md", "min-h-12")}>
          <Icon name="close" size={18} />Close
        </button>
      </div>
    );
  }
  if (done) return <p className="text-[14.5px] text-muted">View once {what} · Opened</p>;
  return (
    <div className="grid gap-1">
      {error && <p role="alert" className="error-box">{error}</p>}
      <button type="button" className={buttonClass("secondary", "md", "min-h-12")}
        onClick={async () => { const r = await viewOnceAction(messageId); if (r.pieces) setPieces(r.pieces); else { setError(r.error ?? "Try again."); setDone(true); } }}>
        <Icon name={v.video ? "video" : "image"} size={18} />Open {what} (once)
      </button>
    </div>
  );
}

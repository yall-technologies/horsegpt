"use client";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@core/ui";
import type { FormState } from "./reason-form";

// Admin reply to a support ticket. Can start from a ready-made reply, then edit it to fit.
export function TicketReply({ id, action, replies }: {
  id: string; action: (s: FormState, f: FormData) => Promise<FormState>; replies: { id: string; title: string; body: string }[];
}) {
  const [body, setBody] = useState("");
  // The box empties once a reply is sent, so the thread above can take the next one.
  const [s, run, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await action(prev, fd);
    if (r.done) setBody("");
    return r;
  }, {});
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData();
      fd.set("id", id); fd.set("body", body);
      startTransition(() => run(fd));
    }}>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="rounded-[12px] border border-ok-line bg-ok-soft px-4 py-3 font-semibold text-ok">{s.done}</p>}
      {replies.length > 0 && (
        <div className="field">
          <label htmlFor="ready">Start from a ready-made reply <span className="font-normal text-muted">(optional)</span></label>
          <select id="ready" className="input" defaultValue="" onChange={(e) => {
            const r = replies.find((x) => x.id === e.target.value);
            if (r) setBody(r.body);
          }}>
            <option value="">Pick one</option>
            {replies.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="reply-body">Your reply</label>
        <textarea id="reply-body" className="input" rows={8} maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} required
          aria-describedby="reply-hint" />
        <span id="reply-hint" className="hint">Say what you looked at and what was done. The member sees this in the app and by email.</span>
      </div>
      <Button type="submit" variant="primary" icon="send" disabled={pending || body.trim().length < 2} className="justify-self-start">
        {pending ? "Sending…" : "Send reply"}
      </Button>
    </form>
  );
}

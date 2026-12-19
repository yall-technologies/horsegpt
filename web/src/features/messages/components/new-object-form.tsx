"use client";
import { useActionState, useRef } from "react";
import type { FormState } from "../domain/form-state";
import type { ObjectKind } from "../domain/chat-object";
import { newObjectAction } from "../actions/new-object-action";

// The message text limit (dm_messages_body_check); the question or title is the message's text.
const BODY_MAX_CHARS = 5000;

const COPY: Record<ObjectKind, { title: string; lines: string | null }> = {
  poll: { title: "Question", lines: "Choices, one per line" },
  checklist: { title: "Title", lines: "Items, one per line" },
  event: { title: "Add a note (optional)", lines: null },
};

// The new poll / checklist form, or the note on an event card. One tap sends it (a repeat tap isn't sent twice).
export function NewObjectForm({ threadId, kind, eventId }: { threadId: string; kind: ObjectKind; eventId?: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(newObjectAction, {});
  const clientId = useRef<string | null>(null);
  const c = COPY[kind];
  return (
    <form action={(f) => { clientId.current ??= crypto.randomUUID(); f.set("client_id", clientId.current); run(f); }} className="grid gap-3">
      <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="kind" value={kind} />
      {eventId && <input type="hidden" name="event" value={eventId} />}
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <label className="grid gap-1 font-semibold">{c.title}
        <input name="title" required={kind !== "event"} maxLength={BODY_MAX_CHARS} className="input min-h-12 font-normal" />
      </label>
      {c.lines && (
        <label className="grid gap-1 font-semibold">{c.lines}
          <textarea name="lines" rows={5} required className="input py-3 font-normal" />
        </label>
      )}
      {kind === "poll" && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="multi" className="h-5 w-5" />People can pick more than one</label>}
      <button type="submit" disabled={pending} className="btn btn-primary min-h-12 justify-self-start">{pending ? "Sending…" : "Send"}</button>
    </form>
  );
}

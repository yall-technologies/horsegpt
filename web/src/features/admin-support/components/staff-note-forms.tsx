"use client";
import { startTransition, useActionState, useState, type FormEvent } from "react";
import { Button } from "@core/ui";
import { NOTE_MAX, NOTE_MIN } from "../domain/staff-people";
import { memberNoteAddAction } from "../services/member-note-add-action";
import { memberNoteRemoveAction } from "../services/member-note-remove-action";
import type { FormState } from "./reason-form";

export function AddNote({ member }: { member: string }) {
  const [text, setText] = useState("");
  const [s, run, pending] = useActionState<FormState, FormData>(async (prev, f) => {
    const r = await memberNoteAddAction(prev, f);
    if (r.done) setText("");
    return r;
  }, {});
  // Sent by hand so a failed save keeps every word that was typed.
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const f = new FormData(e.currentTarget);
    startTransition(() => run(f));
  };
  return (
    <form onSubmit={send} className="grid justify-items-start gap-2">
      <input type="hidden" name="member" value={member} />
      <div className="field w-full">
        <label htmlFor="note-body">New private note</label>
        <textarea id="note-body" name="body" className="input" rows={3} required minLength={NOTE_MIN} maxLength={NOTE_MAX} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="font-semibold text-ok">{s.done}</p>}
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? "Saving…" : "Save note"}</Button>
    </form>
  );
}

export function RemoveNote({ note }: { note: string }) {
  const [armed, setArmed] = useState(false);
  const [s, run, pending] = useActionState<FormState, FormData>(memberNoteRemoveAction, {});
  return (
    <form action={run} className="grid justify-items-start gap-1">
      <input type="hidden" name="note" value={note} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <Button type="submit" variant="ghost" size="sm" disabled={pending} aria-live="polite"
        onClick={(e) => { if (!armed) { e.preventDefault(); setArmed(true); } }}>
        {pending ? "Removing…" : armed ? "Tap again to remove" : "Remove my note"}
      </Button>
    </form>
  );
}

"use client";
import { startTransition, useActionState, useState } from "react";
import { Button } from "@core/ui";
import { ticketNoteAction } from "../services/ticket-note-action";
import type { FormState } from "./reason-form";

export function DeskNoteForm({ id }: { id: string }) {
  const [note, setNote] = useState("");
  const [s, run, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await ticketNoteAction(prev, fd);
    if (r.done) setNote("");
    return r;
  }, {});
  return (
    <form className="grid gap-3" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const fd = new FormData(e.currentTarget);
      startTransition(() => run(fd));
    }}>
      <input type="hidden" name="id" value={id} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && <p role="status" className="font-semibold text-ok">{s.done}</p>}
      <div className="field">
        <label htmlFor="staff-note">Note for staff only</label>
        <textarea id="staff-note" name="note" className="input" rows={4} maxLength={8000} value={note} onChange={(e) => setNote(e.target.value)} required
          aria-describedby="staff-note-hint" />
        <span id="staff-note-hint" className="hint">The member never sees this. Nothing is sent to them.</span>
      </div>
      <Button type="submit" disabled={pending || note.trim().length < 2} className="justify-self-start">{pending ? "Saving…" : "Save note"}</Button>
    </form>
  );
}

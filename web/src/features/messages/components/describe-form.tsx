"use client";
import { useActionState } from "react";
import type { FormState } from "../domain/form-state";
import { altAction } from "../actions/alt-action";

// The words for one photo or video: read aloud by screen readers and found by photo search. Empty removes them.
export function DescribeForm({ threadId, messageId, path, current }: { threadId: string; messageId: string; path: string; current: string }) {
  const [s, run, pending] = useActionState<FormState, FormData>(altAction, {});
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="thread" value={threadId} /><input type="hidden" name="message" value={messageId} /><input type="hidden" name="path" value={path} />
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <label className="grid gap-1 font-semibold">Describe this photo
        <textarea name="alt" defaultValue={current} rows={3} className="input font-normal"
          placeholder="For example: bay mare loading into a gooseneck at dusk" />
      </label>
      <button type="submit" disabled={pending} className="btn btn-primary min-h-12 justify-self-start">{pending ? "Saving…" : "Save"}</button>
    </form>
  );
}

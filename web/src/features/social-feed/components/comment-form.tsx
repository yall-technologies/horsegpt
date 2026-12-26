"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { buttonClass } from "@core/ui/button";
import { Icon } from "@core/ui/icons";
import { writeComment, type CommentState } from "../actions/write-comment";

const PHOTOS = "image/jpeg,image/png,image/webp";

/** Writes a comment or, with a parent, a reply. The words stay when sending fails, so trying again is one tap. */
export function CommentForm({ postId, max, parent }: { postId: string; max: number; parent?: { id: string; name: string } }) {
  const [said, run, busy] = useActionState<CommentState, FormData>(writeComment, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  const label = parent ? `Reply to ${parent.name}` : "Write a comment";
  useEffect(() => { if (said.done) form.current?.reset(); }, [said]);
  return (
    <form ref={form} action={run} className="grid gap-2">
      <input type="hidden" name="post" value={postId} />
      {parent && <input type="hidden" name="parent" value={parent.id} />}
      <label htmlFor={id} className="sr-only">{label}</label>
      {said.error && <p role="alert" className="error-box">{said.error}</p>}
      <div className="flex items-end gap-2">
        <textarea id={id} name="body" rows={2} maxLength={max} required placeholder={label} defaultValue={said.text ?? ""} key={said.text ?? "fresh"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.current?.requestSubmit(); }}
          className="input min-h-14 min-w-0 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={busy} className={buttonClass("primary", "md", "shrink-0")}><Icon name="send" size={20} />{busy ? "Sending…" : "Send"}</button>
      </div>
      <div className="field">
        <label htmlFor={`${id}-photo`} className="text-[14.5px]">Add a photo (optional)</label>
        <input id={`${id}-photo`} name="photo" type="file" accept={PHOTOS} className="min-h-12 max-w-full text-[15px]" />
      </div>
    </form>
  );
}

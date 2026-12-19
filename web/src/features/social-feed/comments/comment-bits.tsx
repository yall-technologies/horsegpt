"use client";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { buttonClass } from "@core/ui";
import { CAP_WORD } from "../config/caps";
import { editCommentAction, replyAction, wordAction, type CommentState } from "./comment-actions";

// Client forms for W31: reply (with an optional photo), edit, and the poster's hidden words.
function Said({ s }: { s: CommentState }) {
  return s.error ? <p role="alert" className="error-box">{s.error}</p> : null;
}

export function ReplyForm({ postId, parent, max, label, pages = [] }: { postId: string; parent?: string; max: number; label: string; pages?: { id: string; name: string }[] }) {
  const [s, run, pending] = useActionState<CommentState, FormData>(replyAction, {});
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => { if (s.done) form.current?.reset(); }, [s]);
  return (
    <form ref={form} action={run} className="grid gap-2">
      <input type="hidden" name="post" value={postId} />
      {parent && <input type="hidden" name="parent" value={parent} />}
      <Said s={s} />
      <label htmlFor={id} className="sr-only">{label}</label>
      <textarea id={id} name="body" rows={2} maxLength={max} required placeholder={label} defaultValue={s.text ?? ""} key={s.text ?? "fresh"}
        className="input min-h-14 resize-y py-3 text-[16.5px]" />
      <div className="flex flex-wrap items-center gap-2">
        {pages.length > 0 && (
          <select name="actor_page_id" defaultValue="" aria-label="Comment as" className="input min-h-12">
            <option value="">As me</option>{pages.map((pg) => <option key={pg.id} value={pg.id}>As {pg.name}</option>)}
          </select>
        )}
        <label className="inline-flex min-h-12 cursor-pointer items-center rounded-[12px] px-3 font-semibold hover:bg-side">
          Add photo<input type="file" name="photo" accept="image/*" className="sr-only" />
        </label>
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "ml-auto")}>{pending ? "Sending…" : "Send"}</button>
      </div>
    </form>
  );
}

export function EditForm({ postId, commentId, body, max }: { postId: string; commentId: string; body: string; max: number }) {
  const [s, run, pending] = useActionState<CommentState, FormData>(editCommentAction, {});
  const box = useRef<HTMLDetailsElement>(null);
  // The edit box exists only while Edit is open, so the comment's words appear once on the page.
  const [open, setOpen] = useState(false);
  useEffect(() => { if (s.done && box.current) box.current.open = false; }, [s]);
  return (
    <details ref={box} className="grid gap-2" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="inline-flex min-h-12 cursor-pointer items-center rounded-[12px] px-3 font-semibold hover:bg-side">Edit</summary>
      {open && <form action={run} className="grid gap-2">
        <input type="hidden" name="post" value={postId} /><input type="hidden" name="comment" value={commentId} />
        <Said s={s} />
        <textarea name="body" rows={2} maxLength={max} required defaultValue={s.text ?? body} aria-label="Edit your comment" className="input min-h-14 py-3 text-[16.5px]" />
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>{pending ? "Saving…" : "Save"}</button>
      </form>}
    </details>
  );
}

export function WordForm({ word }: { word?: string }) {
  const [s, run, pending] = useActionState<CommentState, FormData>(wordAction, {});
  if (word) {
    return (
      <form action={run} className="flex items-center justify-between gap-2 rounded-[12px] border border-line px-3">
        <input type="hidden" name="word" value={word} /><input type="hidden" name="do" value="remove" />
        <span>{word}</span>
        <button type="submit" disabled={pending} className="min-h-12 px-2 font-semibold text-error">Remove</button>
      </form>
    );
  }
  return (
    <form action={run} className="grid gap-2">
      <Said s={s} />
      <label className="grid gap-1 font-semibold">Word or phrase
        <input name="word" required maxLength={CAP_WORD} className="input min-h-12" />
      </label>
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "justify-self-start")}>Add</button>
    </form>
  );
}

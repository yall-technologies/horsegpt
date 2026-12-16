"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { commentAction, sendAction, startAction, type FormState } from "@/lib/data/social-actions";
import { COMMENT_MAX, MESSAGE_MAX } from "@/lib/social-core";
import { Icon, buttonClass, cx } from "@/components/ui";

// Text box + Send. Keeps the text when sending fails, so "tap to retry" is one tap.
function TextSend({ action, hidden, label, placeholder, max, sendLabel, rows = 2, sticky }: {
  action: (s: FormState, f: FormData) => Promise<FormState>; hidden: Record<string, string>; label: string; placeholder: string;
  max: number; sendLabel: string; rows?: number; sticky?: boolean;
}) {
  const [s, run, pending] = useActionState<FormState, FormData>(action, {});
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const id = useId();
  useEffect(() => {
    if (s.done && box.current) box.current.value = "";
  }, [s]);
  return (
    <form ref={form} action={run} className={cx("grid gap-2", sticky && "sticky bottom-0 -mx-4 border-t border-line bg-main px-4 pb-3 pt-3 md:mx-0 md:rounded-[16px] md:border md:px-3")}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor={id} className="sr-only">{label}</label>
      {s.error && (
        <p role="alert" className="error-box flex flex-wrap items-center gap-2">
          <span>{s.error}</span>
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea ref={box} id={id} name="body" rows={rows} maxLength={max} required placeholder={placeholder} defaultValue={s.text ?? ""}
          key={s.text ?? "fresh"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.current?.requestSubmit(); }}
          className="input min-h-14 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "shrink-0")}>
          <Icon name="send" size={20} />{pending ? "Sending…" : sendLabel}
        </button>
      </div>
    </form>
  );
}

export function CommentForm({ postId }: { postId: string }) {
  return <TextSend action={commentAction} hidden={{ post: postId }} label="Write a comment" placeholder="Write a comment" max={COMMENT_MAX} sendLabel="Send" />;
}

export function MessageComposer({ threadId }: { threadId: string }) {
  return <TextSend action={sendAction} hidden={{ thread: threadId }} label="Write a message" placeholder="Write a message" max={MESSAGE_MAX} sendLabel="Send" sticky />;
}

export function StartMessage({ to, name }: { to: string; name: string }) {
  return <TextSend action={startAction} hidden={{ to }} label={`Message to ${name}`} placeholder="Say hello" max={MESSAGE_MAX} sendLabel="Send" rows={3} />;
}

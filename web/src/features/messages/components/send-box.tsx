"use client";
import { useActionState, useEffect, useId, useRef, type ReactNode } from "react";
import { Icon, buttonClass, cx } from "@core/ui";
import { useRouter } from "next/navigation";
import type { FormState } from "../domain/form-state";
import { TextFallback } from "./text-fallback";

// Messages' own text box + Send. Keeps the text when sending fails, so Retry is one tap. Keys: Ctrl or Cmd + Enter
// sends anywhere; on a laptop (fine pointer) Enter sends and Shift + Enter makes a new line; the up arrow in an empty box
// edits my last message. With no signal, a chat with my own emergency contact offers Send as text.
// Each message gets a phone-made id (client_id) on its first tap; Retry reuses it, so the server never stores it twice.
export function SendBox({ action, hidden, label, placeholder, rows = 2, sticky, extra, initial, submitLabel = "Send", upHref, textPhone }: {
  action: (s: FormState, f: FormData) => Promise<FormState>; hidden: Record<string, string>; label: string; placeholder: string;
  rows?: number; sticky?: boolean; extra?: ReactNode; initial?: string; submitLabel?: string; upHref?: string; textPhone?: string;
}) {
  const router = useRouter();
  const [s, run, pending] = useActionState<FormState, FormData>(action, {});
  const box = useRef<HTMLTextAreaElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const clientId = useRef<string | null>(null);
  const id = useId();
  useEffect(() => {
    if (!s.done) return;
    clientId.current = null;
    if (box.current) box.current.value = "";
  }, [s]);
  const send = (f: FormData) => {
    clientId.current ??= crypto.randomUUID();
    f.set("client_id", clientId.current);
    run(f);
  };
  return (
    <form ref={form} action={send} className={cx("grid gap-2", sticky && "sticky bottom-0 -mx-4 border-t border-line bg-main px-4 pb-3 pt-3 md:mx-0 md:rounded-[16px] md:border md:px-3 max-md:[body:has(details[data-action-sheet][open])_&]:invisible")}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label htmlFor={id} className="sr-only">{label}</label>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && s.note && <p role="status" className="notice">{s.note}</p>}
      {extra}
      <div className="flex items-end gap-2">
        <textarea ref={box} id={id} name="body" rows={rows} required placeholder={placeholder} defaultValue={s.text ?? initial ?? ""}
          key={s.text ?? "fresh"}
          onKeyDown={(e) => {
            const laptop = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey || (laptop && !e.shiftKey && !e.nativeEvent.isComposing))) { e.preventDefault(); form.current?.requestSubmit(); }
            else if (e.key === "ArrowUp" && upHref && !e.currentTarget.value) { e.preventDefault(); router.push(upHref); }
          }}
          className="input min-h-14 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "min-h-12 shrink-0")}>
          <Icon name="send" size={20} />{pending ? `${submitLabel}…` : submitLabel}
        </button>
      </div>
      {textPhone && <TextFallback phone={textPhone} boxId={id} failed={Boolean(s.error)} />}
    </form>
  );
}

"use client";
import { useActionState, useEffect, useId, useRef } from "react";
import { Icon, buttonClass, cx } from "@core/ui";
import type { FormState } from "../domain/form-state";

// Messages' own text box + Send. Keeps the text when sending fails, so Retry is one tap; Ctrl or Cmd + Enter sends.
export function SendBox({ action, hidden, label, placeholder, rows = 2, sticky }: {
  action: (s: FormState, f: FormData) => Promise<FormState>; hidden: Record<string, string>; label: string; placeholder: string;
  rows?: number; sticky?: boolean;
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
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      <div className="flex items-end gap-2">
        <textarea ref={box} id={id} name="body" rows={rows} required placeholder={placeholder} defaultValue={s.text ?? ""}
          key={s.text ?? "fresh"}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) form.current?.requestSubmit(); }}
          className="input min-h-14 flex-1 resize-y py-3 text-[16.5px]" />
        <button type="submit" disabled={pending} className={buttonClass("primary", "md", "min-h-12 shrink-0")}>
          <Icon name="send" size={20} />{pending ? "Sending…" : "Send"}
        </button>
      </div>
    </form>
  );
}

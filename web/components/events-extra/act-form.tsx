"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@core/ui/button";
import { FormNote } from "@/components/care/fields";
import { cx } from "@core/ui/cx";

// A form wired to a server action that returns { ok, message }. Shows "Saving…" at once, then the result in words
// (read out by screen readers). Clears itself after a save when reset is set. No full page reload.
export type ActResult = { ok: boolean; message: string } | null;
export type Act = (prev: ActResult, f: FormData) => Promise<ActResult>;

// A row's own Remove button disappears with the row, so its "Removed." note would vanish before anyone reads it.
// Inline forms put their success words in one status line on the page instead, which outlives the row.
function announceDone(message: string) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("act-done");
  if (!el) {
    el = document.createElement("div");
    el.id = "act-done";
    el.setAttribute("role", "status");
    el.className = "fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-[12px] border border-line bg-card px-4 py-2 text-[15.5px] font-semibold shadow-lg md:bottom-6";
    document.body.appendChild(el);
  }
  el.textContent = message;
  const mine = message;
  setTimeout(() => { if (el && el.textContent === mine) el.remove(); }, 8000);
}

export function ActForm({ action, hidden, submit, variant = "primary", size = "md", reset, children, className, note = true, inline, sure = null }: {
  action: Act; hidden?: Record<string, string>; submit: ReactNode; variant?: ButtonVariant; size?: ButtonSize; reset?: boolean;
  children?: ReactNode; className?: string; note?: boolean; inline?: boolean; sure?: string | null;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [result, run, pending] = useActionState<ActResult, FormData>(async (prev, fd) => {
    try {
      const r = await action(prev, fd);
      if (inline && r?.ok) announceDone(r.message);
      return r;
    } catch { return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." }; }
  }, null);
  useEffect(() => { if (reset && result?.ok) ref.current?.reset(); }, [result, reset]);
  return (
    <form ref={ref} action={run} className={cx(inline ? "flex flex-wrap items-center gap-2" : "grid gap-3", className)} aria-busy={pending}>
      {Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <div className={cx(!inline && "flex flex-wrap items-center gap-3")}>
        <SureButton type="submit" again={sure} variant={variant} size={size} disabled={pending} className={cx(!inline && "w-full md:w-auto")}>
          {pending ? "Saving…" : submit}
        </SureButton>
      </div>
      {note && !(inline && result?.ok) && <FormNote result={result} />}
    </form>
  );
}

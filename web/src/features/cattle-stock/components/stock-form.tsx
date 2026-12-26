"use client";
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { Icon, type IconName } from "@core/ui/icons";
import { undoAction } from "../actions/undo";
import type { FormResult } from "../domain/form";
import { fieldsOf, keep, KEPT_EVENT, type KeepKind } from "../domain/outbox";
import { usePhoneMember } from "./phone-member";

const LOST: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." };
const FULL: FormResult = { ok: false, message: "No signal, and this phone has no room to keep it. Write it down and try again." };
const KEPT: FormResult = { ok: true, message: "No signal. Kept on this phone, and it goes in when the signal is back." };
const isRedirect = (e: unknown) => Boolean(e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT"));

/**
 * A form for the stock screens. It keeps what was typed until it is saved, says what happened in words, and offers Undo after a log.
 * confirm: a second press, with these words, before anything is deleted. keepAs: with no signal the log waits on the phone and goes in later. onDone runs after a save.
 */
export function StockForm({ action, submit, icon, variant = "primary", size = "md", hidden, children, className, inline, keepAs, onDone, confirm }: {
  action: (prev: FormResult, f: FormData) => Promise<FormResult>; submit: ReactNode; icon?: IconName; variant?: ButtonVariant; size?: ButtonSize; hidden?: Record<string, string>;
  children?: ReactNode; className?: string; inline?: boolean; keepAs?: KeepKind; onDone?: () => void; confirm?: string;
}) {
  const who = usePhoneMember();
  const form = useRef<HTMLFormElement>(null), tap = useRef<string | null>(null);
  const [undone, setUndone] = useState<FormResult>(null);
  const [result, run, pending] = useActionState<FormResult, FormData>(async (prev, f) => {
    f.set("tap", (tap.current ??= crypto.randomUUID()));
    setUndone(null);
    let r: FormResult;
    try { r = await action(prev, f); } catch (e) {
      if (isRedirect(e)) throw e;
      if (!keepAs || !who) return LOST;
      if (!keep(localStorage, who, { kind: keepAs, at: new Date().toISOString(), fields: fieldsOf(f) })) return FULL;
      window.dispatchEvent(new Event(KEPT_EVENT));
      r = KEPT;
    }
    if (r?.ok) { tap.current = null; form.current?.reset(); onDone?.(); }
    return r;
  }, null);
  const [armed, setArmed] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const undo = async (id: string) => { setUndoing(true); setUndone(await undoAction(id).catch(() => LOST)); setUndoing(false); };
  // React empties a form after every run. Posting by hand keeps what was typed until it is saved.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); if (confirm && !armed) { setArmed(true); return; } setArmed(false); const f = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(f)); };
  const say = undone ?? result;
  const note = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (say && !say.ok) note.current?.scrollIntoView({ block: "nearest" }); }, [say]);
  return (
    <form ref={form} action={run} onSubmit={onSubmit} className={cx(inline ? "flex flex-wrap items-center gap-2" : "grid gap-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Button type="submit" icon={icon} variant={variant} size={size} disabled={pending} aria-busy={pending} className={cx(!inline && "justify-self-start")}>{pending ? "Saving…" : armed ? confirm : submit}</Button>
      {armed && !pending && <Button size={size} variant="secondary" className={cx(!inline && "justify-self-start")} onClick={() => setArmed(false)}>Keep it</Button>}
      {say && (
        <p ref={note} role={say.ok ? "status" : "alert"} className={cx("flex flex-wrap items-center gap-2 rounded-[12px] border px-3 py-2 text-[15.5px] font-semibold", say.ok ? "border-ok-line bg-ok-soft" : "border-error-line bg-error-soft", inline && "basis-full")}>
          <Icon name={say.ok ? "check" : "alert"} className={cx("shrink-0", say.ok ? "text-ok" : "text-error")} /><span className="min-w-0 flex-1">{say.message}</span>
          {say.ok && say.undo && <Button size="sm" variant="ghost" disabled={undoing} onClick={() => { if (say.undo) void undo(say.undo); }}>Undo</Button>}
        </p>
      )}
    </form>
  );
}

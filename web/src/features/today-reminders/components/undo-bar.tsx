"use client";
import { useEffect, useState, useTransition } from "react";
import { Button, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";
import { undoDoneAction } from "../actions/undo-done";
import type { Undo } from "../domain/action-result";

type Said = { ok: boolean; message: string; undo?: Undo };
const EVENT = "today:said";
const SHOWN_MS = 12_000;

/** Says what a tap did, from any row, even one that has just left the list. */
export const say = (d: Said) => window.dispatchEvent(new CustomEvent<Said>(EVENT, { detail: d }));

/** One line above everything with what just happened, and Undo while it still can be undone. One per page. */
export function UndoBar() {
  const [said, setSaid] = useState<Said | null>(null);
  const [pending, go] = useTransition();
  useEffect(() => {
    const hear = (e: Event) => setSaid((e as CustomEvent<Said>).detail);
    window.addEventListener(EVENT, hear);
    return () => window.removeEventListener(EVENT, hear);
  }, []);
  useEffect(() => {
    if (!said) return;
    const t = setTimeout(() => setSaid(null), SHOWN_MS);
    return () => clearTimeout(t);
  }, [said]);
  const undo = said?.undo;
  return (
    <div role="status" aria-live="polite" className={cx(said ? "fixed inset-x-3 top-3 z-50 mx-auto flex max-w-[560px] items-center gap-3 rounded-[14px] border bg-card py-2 pl-4 pr-2 shadow-[var(--shadow-pop)] print:hidden" : "sr-only", said?.ok ? "border-line" : "border-error-line")}>
      {said && (
        <>
          <Icon name={said.ok ? "check" : "alert"} className={cx("shrink-0", said.ok ? "text-ok" : "text-error")} />
          <p className="min-w-0 flex-1 font-semibold long-text">{said.message}</p>
          {undo && <Button size="sm" disabled={pending} onClick={() => go(async () => setSaid(await undoDoneAction(undo)))}>{pending ? "Undoing..." : "Undo"}</Button>}
          <Button size="icon" variant="ghost" icon="close" aria-label="Close" onClick={() => setSaid(null)} />
        </>
      )}
    </div>
  );
}

"use client";
import { useActionState, type ReactNode } from "react";
import type { ActionResult } from "@/components/community/action-form";
import { cx } from "@core/ui/cx";

type Values = Record<string, string | undefined>;

/** One button (or a few boxes) that does one thing. What happened is said right under it. */
export function QuickForm({ action, hidden, children, className }: {
  action: (prev: ActionResult, form: FormData) => Promise<ActionResult>; hidden: Values; children: ReactNode; className?: string;
}) {
  const [said, run, busy] = useActionState(action, null);
  return (
    <form action={run} aria-busy={busy} className={cx("grid gap-1", busy && "opacity-60", className)}>
      {Object.entries(hidden).map(([k, v]) => (v === undefined ? null : <input key={k} type="hidden" name={k} value={v} />))}
      {children}
      <p role={said && !said.ok ? "alert" : "status"} className={cx("px-1 text-[14px] empty:hidden", said && !said.ok ? "font-semibold text-error" : "text-muted")}>{said?.message}</p>
    </form>
  );
}

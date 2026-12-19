"use client";
import { useActionState, type ReactNode } from "react";
import { Button, cx } from "@core/ui";
import type { AdminState } from "./admin-actions";

type Act = (s: AdminState, f: FormData) => Promise<AdminState>;

// One admin change: hidden values, optional fields, a reason (logged), one button.
export function ReasonForm({ action, hidden, label, children, danger }: { action: Act; hidden: Record<string, string>; label: string; children?: ReactNode; danger?: boolean }) {
  const [s, run, pending] = useActionState<AdminState, FormData>(action, {});
  return (
    <form action={run} className="flex flex-wrap items-end gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <label className="grid min-w-[180px] flex-1 gap-1 text-[14.5px]">
        <span className="font-semibold">Why</span>
        <input name="reason" required minLength={5} maxLength={500} className="input" placeholder="Reason for the log" />
      </label>
      <Button type="submit" size="sm" variant={danger ? "danger" : "primary"} disabled={pending}>{pending ? "Saving…" : label}</Button>
      <p role={s.error ? "alert" : "status"} className={cx("basis-full text-[14.5px] empty:hidden", s.error ? "text-error" : "font-semibold text-ok")}>{s.error ?? (s.done ? "Saved and logged." : "")}</p>
    </form>
  );
}

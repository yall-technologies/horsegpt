"use client";
import { useState } from "react";
import { Button } from "@core/ui";
import type { PlanAction, PlanChange } from "../domain/plan-change";

type Props = { now: PlanChange; starts: string; busy: boolean; onSend: (a: PlanAction) => void; onClose: () => void };

export function BreakForm({ now, starts, busy, onSend, onClose }: Props) {
  const [months, setMonths] = useState(now.break_months[0] ?? 1);
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); onSend({ action: "break", months }); }}>
      <fieldset className="grid gap-1">
        <legend className="font-bold">How long?</legend>
        {now.break_months.map((m) => (
          <label key={m} className="flex min-h-12 cursor-pointer items-center gap-3">
            <input type="radio" name="break" checked={months === m} onChange={() => setMonths(m)} className="size-5 accent-teal" />{m === 1 ? "1 month" : `${m} months`}
          </label>
        ))}
      </fieldset>
      <p className="text-[15px] text-muted">The break starts {starts}, when the time you paid for ends. You&rsquo;re on Free until your plan and its normal bill come back.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : "Start my break"}</Button>
        <Button variant="secondary" onClick={onClose} disabled={busy}>Never mind</Button>
      </div>
    </form>
  );
}

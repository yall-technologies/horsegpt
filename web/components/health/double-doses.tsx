"use client";
import { useState, useTransition } from "react";
import { Button } from "@core/ui/button";
import { Note } from "@/components/riding/dialog";
import { answerDoubleDoseAction } from "@/app/(app)/health/dose-actions";
import type { DoubleDoseView } from "@/lib/data/double-doses";

const NO_SIGNAL = "No signal. Nothing changed: try again.";

/** Warns everyone on the horse when one medicine was logged twice, until someone says what happened. */
export function DoubleDoses({ rows, names }: { rows: DoubleDoseView[]; names?: Record<string, string> }) {
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  const answer = (d: DoubleDoseView, what: "twice" | "once") => start(async () => {
    try { setResult(await answerDoubleDoseAction(d.recordId, what)); } catch { setResult({ ok: false, message: NO_SIGNAL }); }
  });
  return (
    <div className="grid gap-3">
      {rows.map((d) => (
        <div key={d.recordId} role="alert" className="grid gap-3 rounded-[12px] border border-error bg-error-soft p-4">
          <p className="long-text font-semibold">{names?.[d.horseId] ? `${names[d.horseId]}: ` : ""}{d.words}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={pending} onClick={() => answer(d, "once")}>Given once, logged twice</Button>
            <Button size="sm" disabled={pending} onClick={() => answer(d, "twice")}>Given twice</Button>
          </div>
        </div>
      ))}
      <Note r={result} />
    </div>
  );
}

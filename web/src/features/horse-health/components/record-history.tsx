"use client";
import { useEffect, useState } from "react";
import { Button } from "@core/ui/button";
import { recordHistoryAction, type HistoryAnswer } from "../actions/record-history";

const NO_SIGNAL: HistoryAnswer = { ok: false, message: "No signal. Try again when you're back online." };

/** What one record said before each change, read when it's opened. */
export function RecordHistory({ recordId }: { recordId: string }) {
  const [answer, setAnswer] = useState<HistoryAnswer | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let here = true;
    recordHistoryAction(recordId).catch(() => NO_SIGNAL).then((a) => { if (here) setAnswer(a); });
    return () => { here = false; };
  }, [recordId, tries]);
  if (!answer) return <p role="status" className="text-muted">Reading the history…</p>;
  if (!answer.ok) return <div className="grid justify-items-start gap-3"><p role="alert">{answer.message}</p><Button icon="retry" onClick={() => { setAnswer(null); setTries((n) => n + 1); }}>Try again</Button></div>;
  if (!answer.steps.length) return <p>Nobody has changed this record.</p>;
  return (
    <ol className="grid gap-3">
      {answer.steps.map((s) => (
        <li key={s.id} className="rounded-[12px] border border-line p-3">
          <p className="font-semibold long-text">{s.who} changed it</p>
          <p className="num text-[15px] text-muted">{s.when}</p>
          <ul className="mt-2 grid gap-1">
            {s.lines.map((l) => <li key={l.label} className="long-text"><span className="font-semibold">{l.label}:</span> {l.before} <span className="text-muted">became</span> {l.after}</li>)}
          </ul>
        </li>
      ))}
    </ol>
  );
}

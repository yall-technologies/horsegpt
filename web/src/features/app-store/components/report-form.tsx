"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { reportApp } from "../actions/report-app";
import { REPORT_REASONS, type ReportReason } from "../domain/made-words";
import { useAppCall } from "./use-app-call";

const NOTE_MAX = 1000;

/** Folded until tapped: why, a note if they like, send. Staff read it in Admin. */
export function ReportAppForm({ kind, id, label }: { kind: "review" | "mini_app"; id: string; label: string }) {
  const box = useId();
  const [reason, setReason] = useState<ReportReason | "">("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const { error, busy, run } = useAppCall();
  if (sent) return <p role="status" className="text-[15px] font-semibold text-ok">Thanks. A person will look at it.</p>;
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] text-muted underline">{label}</summary>
      <form className="mt-2 grid gap-3 rounded-[14px] border border-line bg-card p-4" onSubmit={(e) => { e.preventDefault(); if (reason) run(() => reportApp(kind, id, reason, note), () => setSent(true)); }}>
        <div className="field">
          <label htmlFor={`${box}-why`}>What&rsquo;s wrong?</label>
          <select id={`${box}-why`} className="input" required value={reason} onChange={(e) => setReason(e.target.value as ReportReason | "")}>
            <option value="">Pick one</option>
            {REPORT_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${box}-note`}>Anything else? (optional)</label>
          <textarea id={`${box}-note`} className="input" rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        {error && <p role="alert" className="error-box">{error}</p>}
        <Button type="submit" size="sm" className="justify-self-start" disabled={busy}>{busy ? "Sending" : "Send report"}</Button>
      </form>
    </details>
  );
}

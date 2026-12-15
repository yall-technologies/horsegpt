"use client";
import { useActionState } from "react";
import { reportItem, type ReportState } from "@/app/(app)/safety/actions";
import { REPORT_REASONS, type ReportKind } from "@/lib/safety";
import { ConfirmButton } from "@/components/confirm-button";

// "Report" opens a short form: a reason, an optional note, and a send button that needs two taps.
export function ReportForm({ kind, id, what }: { kind: ReportKind; id: string; what: string }) {
  const [s, action, pending] = useActionState<ReportState, FormData>(reportItem, {});
  const key = `${kind}-${id}`;
  if (s.sent) return <p role="status" className="notice">Thanks. Your report about {what} was sent. An admin will review it.</p>;
  return (
    <details className="panel p-2">
      <summary className="inline-flex min-h-11 items-center px-2 font-semibold cursor-pointer text-error">Report {what}</summary>
      <form action={action} className="grid gap-3 p-2">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <div className="field">
          <label htmlFor={`reason-${key}`}>What&rsquo;s wrong?</label>
          <select id={`reason-${key}`} name="reason" className="input" required defaultValue="">
            <option value="" disabled>Pick a reason</option>
            {REPORT_REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`note-${key}`}>Note for the admin (optional)</label>
          <textarea id={`note-${key}`} name="note" className="input" rows={3} maxLength={1000} />
        </div>
        <div>{pending ? <p role="status">Sending…</p> : <ConfirmButton label="Send report" confirmLabel="Tap again to send the report" />}</div>
      </form>
    </details>
  );
}

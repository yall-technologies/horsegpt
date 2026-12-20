"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { reportItem } from "../actions/report-item";
import type { ReportState } from "../domain/report-state";
import { REPORT_REASONS, type ReportKind } from "../config/report-reasons";
import { Button, Icon } from "@core/ui";
import { cx } from "@core/ui/cx";

// "Report" opens a short form: pick a reason, add a note if you like, send (a second tap confirms).
const BARE_6000 = 6000;
export function ReportForm({ kind, id, what }: { kind: ReportKind; id: string; what: string }) {
  const [s, action, pending] = useActionState<ReportState, FormData>(reportItem, {});
  const [reason, setReason] = useState("");
  const [armed, setArmed] = useState(false);
  const key = `${kind}-${id}`;
  if (s.sent) {
    return (
      <p role="status" className="grid gap-1 rounded-[14px] border border-ok-line bg-ok-soft px-4 py-3">
        <span className="font-semibold text-ok">Thanks. Your report about {what} was sent.</span>
        <span>A person reviews it. <Link href="/safety">See what happened to your reports</Link>.</span>
      </p>
    );
  }
  return (
    <details className="rounded-[14px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold text-error"><Icon name="flag" />Report {what}</summary>
      <form action={action} className="grid gap-4 px-4 pb-4 pt-1">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">What&rsquo;s wrong?</legend>
          {REPORT_REASONS.map(([v, l]) => (
            <label key={v} className={cx("flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] px-3",
              "has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-teal",
              reason === v ? "border-ink bg-soft font-semibold" : "border-line")}>
              <input type="radio" name="reason" value={v} required checked={reason === v} onChange={() => setReason(v)} className="h-5 w-5 accent-teal" />{l}
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor={`note-${key}`}>Note for the reviewer <span className="font-normal text-muted">(optional)</span></label>
          <textarea id={`note-${key}`} name="note" className="input" rows={3} maxLength={1000} />
        </div>
        <Button type="submit" variant="danger" disabled={pending || !reason} className="w-full sm:w-auto sm:justify-self-start"
          onClick={(e) => { if (!armed) { e.preventDefault(); setArmed(true); setTimeout(() => setArmed(false), BARE_6000); } }}>
          {pending ? "Sending…" : armed ? "Tap again to send the report" : "Send report"}
        </Button>
      </form>
    </details>
  );
}

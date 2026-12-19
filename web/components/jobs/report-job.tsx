"use client";
import { useActionState, useState } from "react";
import { reportJob, type JobReportState } from "@/app/(app)/jobs/actions";
import { REPORT_REASONS } from "@features/trust-safety";
import { Button, Icon, cx } from "@/components/ui";

// "Report this post": pick a reason, add a note if you like, send (a second tap confirms).
export function ReportJob({ jobId, reported }: { jobId: string; reported: boolean }) {
  const [s, run, pending] = useActionState<JobReportState, FormData>(reportJob, {});
  const [reason, setReason] = useState("");
  const [armed, setArmed] = useState(false);
  if (s.sent || reported) {
    return <p role="status" className="rounded-[14px] border border-[#B9D8BF] bg-ok-soft px-4 py-3 text-ok">Thanks. You reported this post. A person reviews it.</p>;
  }
  return (
    <details className="rounded-[14px] border border-line bg-card">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold text-error"><Icon name="flag" />Report this post</summary>
      <form action={run} className="grid gap-4 px-4 pb-4 pt-1">
        <input type="hidden" name="id" value={jobId} />
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">What&rsquo;s wrong?</legend>
          {REPORT_REASONS.map(([v, l]) => (
            <label key={v} className={cx("flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border-[1.5px] px-3",
              reason === v ? "border-ink bg-soft font-semibold" : "border-line")}>
              <input type="radio" name="reason" value={v} required checked={reason === v} onChange={() => setReason(v)} className="h-5 w-5 accent-teal" />{l}
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor={`jr-${jobId}`}>Note for the reviewer <span className="font-normal text-muted">(optional)</span></label>
          <textarea id={`jr-${jobId}`} name="note" className="input" rows={3} maxLength={1000} />
        </div>
        <Button type="submit" variant="danger" disabled={pending || !reason} className="sm:justify-self-start"
          onClick={(e) => { if (!armed) { e.preventDefault(); setArmed(true); setTimeout(() => setArmed(false), 6000); } }}>
          {pending ? "Sending…" : armed ? "Tap again to send the report" : "Send report"}
        </Button>
      </form>
    </details>
  );
}

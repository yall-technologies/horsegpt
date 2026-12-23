"use client";
import { useActionState, useId } from "react";
import Link from "next/link";
import { reportSocialAction, type FormState } from "@/lib/data/social-actions";
import { REPORT_REASONS } from "@features/trust-safety";
import { Icon, buttonClass, cx } from "@core/ui";

// "Report" opens a short list right where you are: pick a reason, Send. Two taps, note optional.
// kind: what is reported (report_item takes posts, comments, messages and members).
export function ReportSheet({ kind, id, what, open, compact }: {
  kind: "post" | "comment" | "message" | "member"; id: string; what: string; open?: boolean; compact?: boolean;
}) {
  const [s, action, pending] = useActionState<FormState, FormData>(reportSocialAction, {});
  const key = useId();
  if (s.done) {
    return <p role="status" className="rounded-[12px] border border-line bg-side px-4 py-3 text-[15px]">Report sent. An admin will look at {what}. They won&rsquo;t be told who reported it. <Link href="/safety" className="underline">See your reports</Link>.</p>;
  }
  return (
    <details className="group" open={open}>
      <summary className={cx(buttonClass(compact ? "ghost" : "secondary", "sm", "list-none [&::-webkit-details-marker]:hidden"), compact && "min-w-11 px-2.5 font-normal text-muted")}>
        <Icon name="flag" size={compact ? 20 : 18} /><span className={compact ? "sr-only" : undefined}>Report</span>
      </summary>
      <form action={action} className="mt-2 grid gap-3 rounded-[16px] border border-line bg-card p-4">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 font-semibold">What&rsquo;s wrong with {what}?</legend>
          {REPORT_REASONS.map(([v, l]) => (
            <label key={v} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="reason" value={v} required className="h-5 w-5 accent-[var(--color-teal)]" />
              <span>{l}</span>
            </label>
          ))}
        </fieldset>
        <div className="field">
          <label htmlFor={`${key}-note`}>Note for the admin (optional)</label>
          <textarea id={`${key}-note`} name="note" rows={2} maxLength={900} className="input" />
        </div>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <p className="text-[14.5px] text-muted">If someone is in danger right now, call 911 first.</p>
        <button type="submit" disabled={pending} className={buttonClass("danger", "md", "justify-self-start")}>
          {pending ? "Sending…" : "Send report"}
        </button>
      </form>
    </details>
  );
}

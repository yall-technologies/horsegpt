"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui/button";
import { Field, Select, TextArea } from "@/components/care/fields";
import { reportRunAction } from "../../actions/report-run";
import type { FormResult } from "../../domain/form";

const NOTE_MAX = 1000;
const REASONS: [string, string][] = [
  ["spam", "Spam or selling"], ["fake", "Fake or not a real run"], ["harassment", "Bullying or harassment"], ["animal_welfare", "A horse is being hurt"],
  ["minor", "A child's safety or privacy"], ["inappropriate", "Something that shouldn't be here"], ["other", "Something else"],
];

/** Tells staff about somebody else's run. */
export function ReportForm({ logId }: { logId: string }) {
  const id = useId();
  const [result, action, pending] = useActionState<FormResult, FormData>(reportRunAction, null);
  return (
    <details className="rounded-[14px] border border-line bg-card px-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Report this run</summary>
      <form action={action} className="grid gap-3 pb-3">
        <input type="hidden" name="log" value={logId} />
        <Field label="What is wrong?" htmlFor={`${id}-reason`}>
          <Select id={`${id}-reason`} name="reason" required defaultValue="">
            <option value="" disabled>Pick a reason</option>
            {REASONS.map(([v, words]) => <option key={v} value={v}>{words}</option>)}
          </Select>
        </Field>
        <Field label="Tell us more (if you like)" htmlFor={`${id}-note`}><TextArea id={`${id}-note`} name="note" maxLength={NOTE_MAX} /></Field>
        <div><Button type="submit" disabled={pending}>{pending ? "Sending…" : "Send report"}</Button></div>
        {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "rounded-[12px] border border-ok-line bg-ok-soft px-3 py-2" : "rounded-[12px] border border-error-line bg-error-soft px-3 py-2"}>{result.message}</p>}
      </form>
    </details>
  );
}

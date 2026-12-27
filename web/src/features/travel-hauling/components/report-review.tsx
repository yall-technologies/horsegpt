"use client";
import { useId } from "react";
import { Field, TextArea } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { REPORT_REASONS } from "@features/trust-safety";
import { Icon } from "@core/ui";
import { reportReviewAction } from "../actions/report-review";
import type { ReviewKind } from "../data/reviews";
import type { FormResult } from "../domain/form";
import { REPORT_NOTE_MAX } from "./haul-limits";

/** "Report this review" opens the reasons. Once it's sent, the form goes and the answer stays. */
export function ReportReview({ kind, id }: { kind: ReviewKind; id: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(reportReviewAction, null);
  const key = useId();
  if (s?.ok) return <Note result={s} />;
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-muted"><Icon name="flag" size={18} />Report this review</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 pt-1">
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="review" value={id} />
        <fieldset className="grid gap-2">
          <legend className="mb-1 font-semibold">What&rsquo;s wrong?</legend>
          {REPORT_REASONS.map(([v, l]) => (
            <label key={v} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 has-[:checked]:border-ink has-[:checked]:bg-soft">
              <input type="radio" name="reason" value={v} required className="h-5 w-5 accent-[var(--color-teal)]" />{l}
            </label>
          ))}
        </fieldset>
        <Field label="Note for the reviewer (optional)" htmlFor={key}><TextArea id={key} name="note" maxLength={REPORT_NOTE_MAX} /></Field>
        <Note result={s} />
        <Submit pending={pending} busy="Sending…" variant="secondary" icon="flag" className="justify-self-start">Send report</Submit>
      </form>
    </details>
  );
}

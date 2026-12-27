"use client";
import { useActionState } from "react";
import { ConfirmButton } from "@core/ui";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { caseClose } from "../actions/case-close";
import { decideSale } from "../actions/decide-sale";
import { deskRefund } from "../actions/desk-refund";
import { deskReport } from "../actions/desk-report";
import { TEXT } from "../domain/form";

/** A card sale: pay it out, hand it back to the buyer to release, or refund it. */
export function CardDecision({ order, held }: { order: string; held: boolean }) {
  const [decided, decide, deciding] = useActionState(decideSale, null);
  const [refunded, refund, refunding] = useActionState(deskRefund, null);
  return (
    <div className="grid gap-3">
      {held && (
        <form action={decide} className="grid gap-2">
          <input type="hidden" name="order" value={order} />
          <Field label="Why? This is kept in the log." htmlFor={`decide-${order}`}><TextArea id={`decide-${order}`} name="reason" required maxLength={TEXT.body} /></Field>
          <div className="flex flex-wrap gap-2">
            <ConfirmButton className="btn btn-secondary" name="decision" value="release" label="Release to the seller" confirmLabel="Yes, release it" disabled={deciding} />
            <ConfirmButton className="btn btn-secondary" name="decision" value="back" label="Hand it back" confirmLabel="Yes, hand it back" disabled={deciding} />
          </div>
          <p className="text-[14.5px] text-muted">Hand it back means the buyer releases it when they are ready.</p>
          <FormNote result={decided} />
        </form>
      )}
      <form action={refund} className="grid gap-2">
        <input type="hidden" name="order" value={order} />
        <Field label="Why refund? Both sides see this." htmlFor={`refund-${order}`}><TextArea id={`refund-${order}`} name="reason" required maxLength={TEXT.body} /></Field>
        <div><ConfirmButton label="Refund the buyer" confirmLabel="Yes, refund" disabled={refunding} /></div>
        <FormNote result={refunded} />
      </form>
    </div>
  );
}

export function CloseForm({ order }: { order: string }) {
  const [r, run, pending] = useActionState(caseClose, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="order" value={order} />
      <Field label="Your answer to both sides" htmlFor={`close-${order}`}><TextArea id={`close-${order}`} name="words" required maxLength={TEXT.body} /></Field>
      <div><ConfirmButton className="btn btn-primary" label="Close the problem" confirmLabel="Yes, close it" disabled={pending} /></div>
      <FormNote result={r} />
    </form>
  );
}

export function ReportDecision({ listing }: { listing: string }) {
  const [r, run, pending] = useActionState(deskReport, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="listing" value={listing} />
      <Field label="Why? The seller sees this if it comes down." htmlFor={`report-${listing}`}><TextArea id={`report-${listing}`} name="reason" required maxLength={TEXT.body} /></Field>
      <div className="flex flex-wrap gap-2">
        <ConfirmButton className="btn btn-secondary" name="decision" value="keep" label="Keep the ad up" confirmLabel="Yes, keep it up" disabled={pending} />
        <ConfirmButton name="decision" value="down" label="Take it down" confirmLabel="Yes, take it down" disabled={pending} />
      </div>
      <FormNote result={r} />
    </form>
  );
}

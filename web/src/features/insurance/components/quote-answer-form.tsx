"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { SaveForm } from "@features/money";
import { quoteAnswerAction } from "../actions/quote-answer-action";
import { BOXES } from "../config/cover-limits";

/** The agent's one answer. */
export function QuoteAnswerSheet({ quoteId }: { quoteId: string }) {
  const id = useId();
  return (
    <Sheet label="Answer" title="Answer this request" icon="pencil">
      <SaveForm action={quoteAnswerAction} name="Answer this request" label="Send answer" busy="Sending...">
        <input type="hidden" name="id" value={quoteId} />
        <Field label="Can you quote it?" htmlFor={`${id}-yes`}><Select id={`${id}-yes`} name="yes"><option value="yes">Yes</option><option value="no">No, not this one</option></Select></Field>
        <Field label="Premium for a year ($)" htmlFor={`${id}-premium`}><TextInput id={`${id}-premium`} name="premium" inputMode="decimal" autoComplete="off" /></Field>
        <Field label="Your answer" htmlFor={`${id}-answer`} hint="You can answer once."><TextArea id={`${id}-answer`} name="answer" maxLength={BOXES.answer} aria-describedby={`${id}-answer-hint`} /></Field>
      </SaveForm>
    </Sheet>
  );
}

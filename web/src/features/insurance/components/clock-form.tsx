"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { SaveForm } from "@features/money";
import { clockStartAction } from "../actions/clock-start-action";
import { BOXES } from "../config/cover-limits";

/** Starts a clock by hand, for something no care record says. */
export function ClockForm({ policyId, hours, about }: { policyId: string; hours: number; about: string }) {
  const id = useId();
  return (
    <Sheet label={<>Something happened<span className="sr-only" data-no-translate>: {about}</span></>} title="Something happened" icon="clock">
      <SaveForm action={clockStartAction} name="Something happened" label="Start the clock">
        <input type="hidden" name="id" value={policyId} />
        <p><span>Hours to tell them on this policy:</span> <span className="num font-semibold">{hours}</span></p>
        <Field label="What happened" htmlFor={id} hint="Like: colic, taken to the clinic."><TextInput id={id} name="what" required maxLength={BOXES.happened} autoComplete="off" aria-describedby={`${id}-hint`} /></Field>
      </SaveForm>
    </Sheet>
  );
}

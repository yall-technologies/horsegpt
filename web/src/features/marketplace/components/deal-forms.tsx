"use client";
import { useActionState } from "react";
import { Button, ConfirmButton } from "@core/ui";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { caseMove } from "../actions/case-move";
import { caseSay } from "../actions/case-say";
import { dealCancel } from "../actions/deal-cancel";
import { dealHandOver } from "../actions/deal-hand-over";
import { dealStep } from "../actions/deal-step";
import { TEXT } from "../domain/form";
import type { DealStep } from "../domain/deal-state";

export function StepForm({ order, step, label }: { order: string; step: DealStep; label: string }) {
  const [r, run, pending] = useActionState(dealStep, null);
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="order" value={order} />
      <input type="hidden" name="step" value={step} />
      <ConfirmButton className="btn btn-primary" label={label} confirmLabel="Yes, that's right" disabled={pending} />
      <FormNote result={r} />
    </form>
  );
}

// What the button says: done at once, asked of the other side, agreed to, or decided by staff.
const OFF = {
  now: { open: "Call off this deal", label: "Call it off", sure: "Yes, call it off" },
  ask: { open: "Ask to call off this deal", label: "Ask the other side", sure: "Yes, ask them" },
  agree: { open: "Agree to call it off", label: "Agree and call it off", sure: "Yes, call it off" },
  staff: { open: "Call off this deal as staff", label: "Call it off", sure: "Yes, call it off" },
} as const;

/** words is false for a member under 18 dealing with an adult: they can ask or agree, and their parent writes. */
export function CallOffForm({ order, how, words }: { order: string; how: keyof typeof OFF; words: boolean }) {
  const [r, run, pending] = useActionState(dealCancel, null);
  const say = OFF[how];
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{say.open}</summary>
      <form action={run} className="grid gap-2 pt-2">
        <input type="hidden" name="order" value={order} />
        {words && how !== "agree" && (
          <Field label="Why are you calling it off?" htmlFor="off-reason" hint="The other side sees this.">
            <TextArea id="off-reason" name="reason" required maxLength={TEXT.long} />
          </Field>
        )}
        <div><ConfirmButton label={say.label} confirmLabel={say.sure} disabled={pending} /></div>
        <FormNote result={r} />
      </form>
    </details>
  );
}

export function ReportForm({ order }: { order: string }) {
  const [r, run, pending] = useActionState(caseSay, null);
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Report a problem</summary>
      <form action={run} className="grid gap-2 pt-2">
        <input type="hidden" name="order" value={order} />
        <input type="hidden" name="open" value="1" />
        <Field label="What went wrong?" htmlFor="problem-body"><TextArea id="problem-body" name="body" required maxLength={TEXT.body} /></Field>
        <div><Button type="submit" disabled={pending}>Send the problem</Button></div>
        <FormNote result={r} />
      </form>
    </details>
  );
}

export function NoteForm({ order }: { order: string }) {
  const [r, run, pending] = useActionState(caseSay, null);
  const field = `note-${order}`;
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="order" value={order} />
      <Field label="Write about the problem" htmlFor={field}><TextArea id={field} name="body" required maxLength={TEXT.body + TEXT.body} /></Field>
      <div><Button type="submit" disabled={pending}>Send</Button></div>
      <FormNote result={r} />
    </form>
  );
}

export function CaseMoveForm({ order, sorted }: { order: string; sorted: boolean }) {
  const [r, run, pending] = useActionState(caseMove, null);
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="order" value={order} />
      <input type="hidden" name="sorted" value={sorted ? "1" : "0"} />
      <ConfirmButton className="btn btn-secondary" label={sorted ? "It's sorted" : "Ask HorseGPT to decide"}
        confirmLabel={sorted ? "Yes, it's sorted" : "Yes, ask HorseGPT"} disabled={pending} />
      <FormNote result={r} />
    </form>
  );
}

export function HandOverForm({ order }: { order: string }) {
  const [r, run, pending] = useActionState(dealHandOver, null);
  return (
    <form action={run} className="grid justify-items-start gap-2">
      <input type="hidden" name="order" value={order} />
      <ConfirmButton className="btn btn-primary" label="Send the horse's record" confirmLabel="Yes, send it" disabled={pending} />
      <FormNote result={r} />
    </form>
  );
}

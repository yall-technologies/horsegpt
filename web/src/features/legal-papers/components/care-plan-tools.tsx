"use client";
import { useActionState } from "react";
import { keepTyped } from "@core/ui/keep-typed";
import { Button, ConfirmButton } from "@core/ui";
import { FormNote } from "@/components/care/fields";
import { PersonPicker } from "@/components/people/person-picker";
import { planShareAction } from "../actions/plan-share-action";
import { planStepAction } from "../actions/plan-step-action";

export function PlanShareForm({ plan }: { plan: string }) {
  const [r, run, pending] = useActionState(planShareAction, null);
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="plan" value={plan} />
      <PersonPicker idPrefix="plan-share" label="The person who takes the horse" hint="Search for a member by name." />
      <div><Button type="submit" disabled={pending}>Share this plan</Button></div>
      <FormNote result={r} />
    </form>
  );
}
const STEPS = {
  unshare: { label: "Stop sharing", confirm: "Yes, stop sharing", look: "btn btn-secondary" }, yes: { label: "Yes, I'll take the horse", confirm: "Yes, tell them", look: "btn btn-primary" },
  no: { label: "No, I can't", confirm: "Yes, tell them no", look: "btn btn-secondary" }, drop: { label: "Delete this plan", confirm: "Yes, delete it", look: "btn btn-danger" },
} as const;
export function PlanStep({ plan, step, seen }: { plan: string; step: keyof typeof STEPS; seen?: string }) {
  const [r, run, pending] = useActionState(planStepAction, null);
  const s = STEPS[step];
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="plan" value={plan} />
      <input type="hidden" name="step" value={step} />
      {seen && <input type="hidden" name="seen" value={seen} />}
      <div><ConfirmButton className={s.look} label={s.label} confirmLabel={s.confirm} disabled={pending} /></div>
      <FormNote result={r} />
    </form>
  );
}

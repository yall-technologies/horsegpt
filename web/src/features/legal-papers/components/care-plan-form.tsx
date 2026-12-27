"use client";
import { useActionState } from "react";
import { keepTyped } from "@core/ui/keep-typed";
import { Button } from "@core/ui";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { planSaveAction } from "../actions/plan-save-action";
import { BOXES } from "../config/limits";
import type { CarePlan } from "../domain/care-plan";

const CENTS = 100;
/** Who takes a horse, what it needs, and the money set aside. */
export function CarePlanForm({ plan, horses, horse }: { plan?: CarePlan; horses: { id: string; name: string }[]; horse?: string }) {
  const [r, run, pending] = useActionState(planSaveAction, null);
  const line = (name: string, label: string, value: string | null | undefined, max: number, hint?: string, required = false) => (
    <Field label={label} htmlFor={`plan-${name}`} hint={hint}><TextInput id={`plan-${name}`} name={name} defaultValue={value ?? ""} maxLength={max} required={required} aria-describedby={hint && `plan-${name}-hint`} /></Field>
  );
  const long = (name: string, label: string, value: string | null | undefined, hint: string) => (
    <Field label={label} htmlFor={`plan-${name}`} hint={hint}><TextArea id={`plan-${name}`} name={name} defaultValue={value ?? ""} maxLength={BOXES.care} aria-describedby={`plan-${name}-hint`} /></Field>
  );
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-4">
      {plan?.shared_at && <p>If you change something, the person named is told and answers again. If you change who takes the horse, sharing stops.</p>}
      {plan ? <input type="hidden" name="horse" value={plan.animal_id ?? ""} /> : (
        <Field label="Horse" htmlFor="plan-horse"><Select id="plan-horse" name="horse" defaultValue={horse ?? ""} required><option value="">Pick a horse</option><HorseOptions horses={horses} /></Select></Field>)}
      {line("guardian_name", "Who takes the horse", plan?.guardian_name, BOXES.name, "Ask them first.", true)}
      {line("guardian_contact", "Their phone or email", plan?.guardian_contact, BOXES.line)}
      {line("backup_name", "Second choice, if they can't", plan?.backup_name, BOXES.name)}
      {line("backup_contact", "Second choice's phone or email", plan?.backup_contact, BOXES.line)}
      {line("money", "Money set aside ($)", plan?.money_cents ? String(plan.money_cents / CENTS) : "", BOXES.line)}
      {line("money_where", "Where the money is", plan?.money_where, BOXES.place, "The account or trust, never its number.")}
      {long("care", "Daily care", plan?.care, "Feed, medicine, vet, farrier and anything a new person must know.")}
      {long("wishes", "Your wishes", plan?.wishes, "Keep, sell or retire the horse, and when to let it go.")}
      {line("papers_at", "Where the horse's papers are", plan?.papers_at, BOXES.place)}
      <div><Button type="submit" disabled={pending}>Save the plan</Button></div>
      <FormNote result={r} />
    </form>
  );
}

import { Field, Select, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box } from "@core/forms/show";
import { saveTerms } from "../actions/save-terms";
import { FIELD, STATES, WORK_KIND } from "../config/limits";
import type { Terms } from "../services/rows";
import { Options, Tick } from "./bits";

/** What is different for one person. Everything is optional. */
export function TermsForm({ crew, t }: { crew: string; t?: Terms }) {
  return (
    <ActionForm action={saveTerms} submit="Save" hidden={{ crew_id: crew, ...(t ? { id: t.id } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First day of work" htmlFor="t-from"><TextInput id="t-from" type="date" name="started_on" defaultValue={box(t?.started_on)} /></Field>
        <Field label="Last day of work" htmlFor="t-to"><TextInput id="t-to" type="date" name="ended_on" defaultValue={box(t?.ended_on)} /></Field>
        <Field label="Emergency contact" htmlFor="t-who"><TextInput id="t-who" name="emergency_name" maxLength={FIELD.name} autoComplete="off" defaultValue={box(t?.emergency_name)} /></Field>
        <Field label="Emergency phone" htmlFor="t-phone"><TextInput id="t-phone" name="emergency_phone" type="tel" maxLength={FIELD.phone} autoComplete="off" defaultValue={box(t?.emergency_phone)} /></Field>
      </div>
      <fieldset className="grid gap-1"><legend className="font-semibold">Tick what fits. It changes which papers you need.</legend>
        <Tick name="under_18" label="Under 18" on={t?.under_18} /><Tick name="h2a" label="Here on an H-2A visa" on={t?.h2a} /><Tick name="student" label="Working student" on={t?.student} /></fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Works in another state" htmlFor="t-state"><Select id="t-state" name="work_state" defaultValue={box(t?.work_state)}><option value="">Same as the rest of the crew</option><Options list={STATES} /></Select></Field>
        <Field label="Another kind of work" htmlFor="t-kind"><Select id="t-kind" name="work_kind" defaultValue={box(t?.work_kind)}><option value="">Same as the rest of the crew</option><Options list={WORK_KIND} /></Select></Field>
      </div>
      <Tick name="no_overtime" label="Don't work out overtime for them" on={t?.no_overtime} />
      <Field label="Why they get no overtime" htmlFor="t-why" hint="Needed when you tick the box above. Get this checked, because being wrong can cost back pay."><TextInput id="t-why" name="no_overtime_why" maxLength={FIELD.why} defaultValue={box(t?.no_overtime_why)} aria-describedby="t-why-hint" /></Field>
      <p className="text-[15px] text-muted">Never type a Social Security, visa, tax or bank number here.</p>
    </ActionForm>
  );
}

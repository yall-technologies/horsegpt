import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { saveApplicant } from "../actions/save-applicant";
import { saveMeet } from "../actions/save-meet";
import { saveOffer } from "../actions/save-offer";
import { saveReference } from "../actions/save-reference";
import { FIELD, HIRED_AS, HIRE_AGAIN, PAY_BY } from "../config/limits";
import type { Applicant, Offer, Reference } from "../services/rows";
import { Options, Tick } from "./bits";

export function ApplicantForm({ a, barnId }: { a?: Applicant; barnId: string | null }) {
  return (
    <ActionForm action={saveApplicant} submit="Save" hidden={{ ...(a ? { id: a.id } : {}), ...(barnId ? { barn_id: barnId } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="a-name"><TextInput id="a-name" name="name" required maxLength={FIELD.name} autoComplete="off" defaultValue={box(a?.name)} /></Field>
        <Field label="Job they want" htmlFor="a-job"><TextInput id="a-job" name="for_job" maxLength={FIELD.title} defaultValue={box(a?.for_job)} /></Field>
        <Field label="Phone" htmlFor="a-phone"><TextInput id="a-phone" name="phone" type="tel" maxLength={FIELD.phone} autoComplete="off" defaultValue={box(a?.phone)} /></Field>
        <Field label="Email" htmlFor="a-email"><TextInput id="a-email" name="email" type="email" maxLength={FIELD.email} autoComplete="off" defaultValue={box(a?.email)} /></Field>
      </div>
      <Field label="Notes" htmlFor="a-notes" hint="They never see this. Write about the work, not their age, health, family or faith."><TextArea id="a-notes" name="notes" maxLength={FIELD.long} defaultValue={box(a?.notes)} aria-describedby="a-notes-hint" /></Field>
    </ActionForm>
  );
}
export function MeetForm({ a, day, time }: { a: Applicant; day: string; time: string }) {
  return (
    <ActionForm action={saveMeet} submit="Save" hidden={{ id: a.id }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Day" htmlFor="m-day" hint={a.meet_at ? "Clear the day and time to cancel it." : undefined}><TextInput id="m-day" type="date" name="meet_day" required={!a.meet_at} defaultValue={day} aria-describedby={a.meet_at ? "m-day-hint" : undefined} /></Field>
        <Field label="Time" htmlFor="m-time"><TextInput id="m-time" type="time" name="meet_time" required={!a.meet_at} defaultValue={time} /></Field>
        <Field label="Where" htmlFor="m-where"><TextInput id="m-where" name="meet_where" maxLength={FIELD.line} defaultValue={box(a.meet_where)} /></Field>
      </div>
    </ActionForm>
  );
}
export function ReferenceForm({ who, r }: { who: string; r?: Reference }) {
  const at = r?.id ?? "new";
  return (
    <ActionForm action={saveReference} submit="Save" hidden={{ applicant_id: who, ...(r ? { id: r.id } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Who to call" htmlFor={`r-name-${at}`}><TextInput id={`r-name-${at}`} name="name" required maxLength={FIELD.name} autoComplete="off" defaultValue={box(r?.name)} /></Field>
        <Field label="How they know each other" htmlFor={`r-rel-${at}`}><TextInput id={`r-rel-${at}`} name="relation" maxLength={FIELD.name} defaultValue={box(r?.relation)} /></Field>
        <Field label="Phone" htmlFor={`r-phone-${at}`}><TextInput id={`r-phone-${at}`} name="phone" type="tel" maxLength={FIELD.phone} autoComplete="off" defaultValue={box(r?.phone)} /></Field>
        <Field label="Day you called" htmlFor={`r-day-${at}`}><TextInput id={`r-day-${at}`} type="date" name="called_on" defaultValue={box(r?.called_on)} /></Field>
        <Field label="Would they hire them again?" htmlFor={`r-again-${at}`}><Select id={`r-again-${at}`} name="hire_again" defaultValue={box(r?.hire_again)}><option value="">Not asked yet</option><Options list={HIRE_AGAIN} /></Select></Field>
      </div>
      <Field label="What they said" htmlFor={`r-said-${at}`}><TextArea id={`r-said-${at}`} name="said" maxLength={FIELD.note} defaultValue={box(r?.said)} /></Field>
    </ActionForm>
  );
}
export function OfferForm({ who, job, o }: { who: string; job: string | null; o?: Offer }) {
  return (
    <ActionForm action={saveOffer} submit="Save the offer" hidden={{ applicant_id: who, ...(o ? { id: o.id } : {}) }} className="gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Job" htmlFor="o-title"><TextInput id="o-title" name="title" required maxLength={FIELD.title} defaultValue={box(o?.title ?? job)} /></Field>
        <Field label="Hired as" htmlFor="o-as" hint="Somebody whose hours and work you set is usually an employee."><Select id="o-as" name="worker_type" defaultValue={o?.worker_type ?? "employee"} aria-describedby="o-as-hint"><Options list={HIRED_AS} /></Select></Field>
        <Field label="How they are paid" htmlFor="o-by"><Select id="o-by" name="pay_by" defaultValue={o?.pay_by ?? "hour"}><Options list={PAY_BY} /></Select></Field>
        <Field label="Pay ($)" htmlFor="o-rate"><TextInput id="o-rate" name="rate" inputMode="decimal" required autoComplete="off" defaultValue={dollarBox(o?.rate_cents)} /></Field>
        <Field label="Hours a week" htmlFor="o-hours"><TextInput id="o-hours" name="hours_week" inputMode="decimal" defaultValue={box(o?.hours_week)} /></Field>
        <Field label="First day" htmlFor="o-day"><TextInput id="o-day" type="date" name="starts_on" defaultValue={box(o?.starts_on)} /></Field>
      </div>
      <Tick name="housing" label="Housing comes with it" on={o?.housing} />
      <Field label="Anything else they should know" htmlFor="o-terms"><TextArea id="o-terms" name="terms" maxLength={FIELD.terms} defaultValue={box(o?.terms)} /></Field>
    </ActionForm>
  );
}

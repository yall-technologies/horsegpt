"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { boxAmount, SaveForm } from "@features/money";
import { applicationSaveAction } from "../actions/application-save-action";
import { applicationStartAction } from "../actions/application-start-action";
import { packetSetAction } from "../actions/packet-set-action";
import { paperAddAction } from "../actions/paper-add-action";
import { BOXES } from "../config/limits";
import { PART_KEYS, PARTS, STATUS, STATUS_KEYS, type Application } from "../domain/application";

const PLAN_ROWS = 8;
const Barn = ({ id }: { id: string | null }) => (id ? <input type="hidden" name="barn" value={id} /> : null);

/** An application for something that isn't on the program list. */
export function StartSheet({ barnId }: { barnId: string | null }) {
  const id = useId();
  return (
    <Sheet label="Add your own" title="Add an application" variant="secondary">
      <SaveForm action={applicationStartAction} name="Add an application" label="Add application">
        <Barn id={barnId} />
        <Field label="What you're applying for" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={BOXES.name} /></Field>
        <Field label="Last day to apply" htmlFor={`${id}-due`} hint="Optional. You get a reminder before it."><TextInput id={`${id}-due`} name="due" type="date" aria-describedby={`${id}-due-hint`} /></Field>
      </SaveForm>
    </Sheet>
  );
}
/** Starts one from a program, with its list of papers. */
export function StartFromProgram({ programId, due }: { programId: string; due: string | null }) {
  const id = useId();
  return (
    <SaveForm action={applicationStartAction} name="Start an application" label="Start my application">
      <input type="hidden" name="program" value={programId} />
      <Field label="Last day to apply" htmlFor={id} hint="Optional. You get a reminder before it."><TextInput id={id} name="due" type="date" defaultValue={due ?? ""} aria-describedby={`${id}-hint`} /></Field>
    </SaveForm>
  );
}
export function ApplicationSheet({ a }: { a: Application }) {
  const id = useId();
  return (
    <Sheet label="Change application" title="Change this application" icon="pencil" variant="secondary">
      <SaveForm action={applicationSaveAction} name="Change this application" label="Save changes">
        <input type="hidden" name="id" value={a.id} />
        <Field label="Name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={BOXES.name} defaultValue={a.name} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Where it stands" htmlFor={`${id}-status`}><Select id={`${id}-status`} name="status" defaultValue={a.status}>{STATUS_KEYS.map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}</Select></Field>
          <Field label="Last day to apply" htmlFor={`${id}-due`}><TextInput id={`${id}-due`} name="due" type="date" defaultValue={a.dueOn ?? ""} /></Field>
          <Field label="Day you sent it" htmlFor={`${id}-sent`}><TextInput id={`${id}-sent`} name="sent" type="date" defaultValue={a.sentOn ?? ""} /></Field>
          <Field label="Amount you ask for ($)" htmlFor={`${id}-asked`}><TextInput id={`${id}-asked`} name="asked" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(a.askedCents)} /></Field>
          <Field label="Amount they gave ($)" htmlFor={`${id}-given`}><TextInput id={`${id}-given`} name="given" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(a.givenCents)} /></Field>
        </div>
        <Field label="Notes, not in the packet" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={BOXES.notes} defaultValue={a.notes ?? ""} /></Field>
      </SaveForm>
    </Sheet>
  );
}
export function PaperAdd({ applicationId }: { applicationId: string }) {
  const id = useId();
  return (
    <SaveForm action={paperAddAction} name="Add a paper" label="Add paper" variant="secondary">
      <input type="hidden" name="id" value={applicationId} />
      <Field label="Another paper you need" htmlFor={id}><TextInput id={id} name="label" required maxLength={BOXES.paper} /></Field>
    </SaveForm>
  );
}
/** What the packet says at the top, and which records go in it. */
export function PacketForm({ a }: { a: Application }) {
  const id = useId();
  return (
    <SaveForm action={packetSetAction} name="What goes in the packet" label="Save packet">
      <input type="hidden" name="id" value={a.id} />
      <Field label="Who is applying" htmlFor={`${id}-who`}><TextInput id={`${id}-who`} name="applicant" maxLength={BOXES.line} defaultValue={a.applicant ?? ""} /></Field>
      <Field label="Your plan, or why you are asking" htmlFor={`${id}-why`} hint="Leave out your Social Security and bank numbers. Give those to the office yourself."><TextArea id={`${id}-why`} name="statement" rows={PLAN_ROWS} maxLength={BOXES.statement} defaultValue={a.statement ?? ""} aria-describedby={`${id}-why-hint`} /></Field>
      <fieldset className="min-w-0"><legend className="mb-1 font-semibold">Records to show</legend>
        {PART_KEYS.map((k) => <label key={k} className="flex min-h-12 items-center gap-3"><input type="checkbox" name="part" value={k} defaultChecked={a.parts.includes(k)} className="h-6 w-6 shrink-0" /><span>{PARTS[k]}</span></label>)}
      </fieldset>
    </SaveForm>
  );
}

"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { SaveForm } from "./save-form";
import { crewSaveAction } from "../actions/crew-save-action";
import { workAddAction } from "../actions/work-add-action";
import { crewPayAction } from "../actions/crew-pay-action";
import { CREW_LIMITS, PAY_BY, PAY_BY_KEYS, WORKER_KEYS, WORKER_TYPES, WORK_WORDS, type PayBy, type Person } from "../domain/crew";
import { boxAmount } from "../domain/form";
import { PAID_HOW, PAID_HOW_KEYS } from "../domain/line";
import { WORDS } from "../config/money-limits";

function PersonFields({ person, barnId, team }: { person?: Person; barnId: string | null; team: { userId: string; name: string }[] }) {
  const id = useId();
  return (
    <SaveForm action={crewSaveAction} name={person ? "Change this person" : "Add a person"} label={person ? "Save changes" : "Add person"}>
      {person && <input type="hidden" name="id" value={person.id} />}
      {!person && barnId && <input type="hidden" name="barn" value={barnId} />}
      {!person && team.length > 0 && (
        <Field label="From the barn team" htmlFor={`${id}-team`} hint="Pick them to bring in their clocked hours later.">
          <Select id={`${id}-team`} name="team" defaultValue="" aria-describedby={`${id}-team-hint`} onChange={(e) => {
            const m = team.find((t) => t.userId === e.target.value);
            const box = e.target.form?.elements.namedItem("name");
            if (m && box instanceof HTMLInputElement) box.value = m.name;
          }}>
            <option value="">Not on the team</option>
            {team.map((m) => <option key={m.userId} value={m.userId} data-no-translate>{m.name}</option>)}
          </Select>
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={WORDS.name} autoComplete="off" defaultValue={person?.name ?? ""} /></Field>
        <Field label="What they are" htmlFor={`${id}-type`}>
          <Select id={`${id}-type`} name="worker_type" defaultValue={person?.type ?? "contractor"}>{WORKER_KEYS.map((k) => <option key={k} value={k}>{WORKER_TYPES[k]}</option>)}</Select>
        </Field>
        <Field label="How they are paid" htmlFor={`${id}-by`}>
          <Select id={`${id}-by`} name="pay_by" defaultValue={person?.payBy ?? "hour"}>{PAY_BY_KEYS.map((k) => <option key={k} value={k}>{PAY_BY[k]}</option>)}</Select>
        </Field>
        <Field label="Usual pay ($)" htmlFor={`${id}-rate`} hint="For one hour, day, job or month."><TextInput id={`${id}-rate`} name="rate" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(person?.rateCents)} aria-describedby={`${id}-rate-hint`} /></Field>
        <Field label="Phone" htmlFor={`${id}-phone`}><TextInput id={`${id}-phone`} name="phone" type="tel" maxLength={CREW_LIMITS.phone} autoComplete="off" defaultValue={person?.phone ?? ""} /></Field>
      </div>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="form_on_file" value="yes" defaultChecked={person?.formOnFile} className="h-6 w-6 accent-[#095751]" />W-9 on file</label>
      <Field label="Notes" htmlFor={`${id}-notes`} hint="Never type a Social Security, tax or bank number."><TextArea id={`${id}-notes`} name="notes" maxLength={WORDS.notes} defaultValue={person?.notes ?? ""} aria-describedby={`${id}-notes-hint`} /></Field>
    </SaveForm>
  );
}

export function PersonSheet({ person, barnId, team = [] }: { person?: Person; barnId: string | null; team?: { userId: string; name: string }[] }) {
  return (
    <Sheet label={person ? "Change" : "Add a person"} title={person ? "Change this person" : "Add a person"} icon={person ? "pencil" : "plus"} variant={person ? "secondary" : "primary"}>
      <PersonFields person={person} barnId={barnId} team={team} />
    </Sheet>
  );
}

function WorkFields({ crewId, payBy, rateCents, today }: { crewId: string; payBy: PayBy; rateCents: number; today: string }) {
  const id = useId();
  const words = WORK_WORDS[payBy];
  return (
    <SaveForm action={workAddAction} name={words.add} label="Save">
      <input type="hidden" name="crew" value={crewId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`How many ${words.many.toLowerCase()}`} htmlFor={`${id}-qty`}><TextInput id={`${id}-qty`} name="qty" inputMode="decimal" required autoComplete="off" defaultValue={payBy === "hour" ? "" : "1"} /></Field>
        <Field label="Day" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        <Field label={words.rate} htmlFor={`${id}-rate`}><TextInput id={`${id}-rate`} name="rate" inputMode="decimal" required autoComplete="off" defaultValue={rateCents ? boxAmount(rateCents) : ""} /></Field>
        <Field label="What they did" htmlFor={`${id}-what`} hint="Optional"><TextInput id={`${id}-what`} name="what" maxLength={CREW_LIMITS.what} autoComplete="off" aria-describedby={`${id}-what-hint`} /></Field>
      </div>
    </SaveForm>
  );
}

export function WorkSheet({ person, today }: { person: Person; today: string }) {
  return (
    <Sheet label={<>{WORK_WORDS[person.payBy].add}<span className="sr-only" data-no-translate>: {person.name}</span></>} title={WORK_WORDS[person.payBy].add}>
      <WorkFields crewId={person.id} payBy={person.payBy} rateCents={person.rateCents} today={today} />
    </Sheet>
  );
}

function PayFields({ crewId, today }: { crewId: string; today: string }) {
  const id = useId();
  return (
    <SaveForm action={crewPayAction} name="Write down pay" label="Write down pay">
      <input type="hidden" name="crew" value={crewId} />
      <p className="text-muted">This only writes it down and adds it to money out. It doesn&apos;t send anything.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pay for work through" htmlFor={`${id}-through`}><TextInput id={`${id}-through`} name="through" type="date" required defaultValue={today} /></Field>
        <Field label="Day you paid" htmlFor={`${id}-paid`}><TextInput id={`${id}-paid`} name="paid_on" type="date" required defaultValue={today} max={today} /></Field>
        <Field label="How you paid" htmlFor={`${id}-how`}>
          <Select id={`${id}-how`} name="how" defaultValue="check">{PAID_HOW_KEYS.map((k) => <option key={k} value={k}>{PAID_HOW[k]}</option>)}</Select>
        </Field>
        <Field label="Flat amount ($)" htmlFor={`${id}-flat`} hint="Optional. Leave empty to pay the unpaid work. A flat amount marks that work paid too."><TextInput id={`${id}-flat`} name="flat" inputMode="decimal" autoComplete="off" aria-describedby={`${id}-flat-hint`} /></Field>
      </div>
    </SaveForm>
  );
}

export function PaySheet({ crewId, today }: { crewId: string; today: string }) {
  return (
    <Sheet label="Write down pay" title="Write down pay" icon="check" variant="secondary">
      <PayFields crewId={crewId} today={today} />
    </Sheet>
  );
}

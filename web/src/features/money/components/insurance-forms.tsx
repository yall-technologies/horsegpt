"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { HorseOptions } from "@/components/horses/horse-options";
import { SaveForm } from "./save-form";
import { policySaveAction } from "../actions/policy-save-action";
import { claimSaveAction } from "../actions/claim-save-action";
import { boxAmount } from "../domain/form";
import type { HorseChoice } from "../domain/book";
import { CLAIM_KEYS, CLAIM_STATUS, POLICY_KEYS, POLICY_KINDS, POLICY_LIMITS, type Claim, type Policy } from "../domain/policy";
import { WORDS } from "../config/money-limits";

export type PolicyValues = Omit<Policy, "claims">;

function PolicyFields({ policy, barnId, horses }: { policy?: PolicyValues; barnId: string | null; horses: HorseChoice[] }) {
  const id = useId();
  const box = (name: string, label: string, value: string, max: number, type = "text") => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} type={type} maxLength={max} autoComplete="off" defaultValue={value} /></Field>
  );
  const amount = (name: string, label: string, cents: number | null | undefined) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} inputMode="decimal" autoComplete="off" defaultValue={boxAmount(cents)} /></Field>
  );
  const day = (name: string, label: string, value: string | null | undefined) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} type="date" defaultValue={value ?? ""} /></Field>
  );
  return (
    <SaveForm action={policySaveAction} name={policy ? "Change this policy" : "Add a policy"} label={policy ? "Save changes" : "Add policy"}>
      {policy ? <><input type="hidden" name="id" value={policy.id} /><input type="hidden" name="status" value={policy.status} /></> : barnId && <input type="hidden" name="barn" value={barnId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Kind" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" defaultValue={policy?.kind ?? "mortality"}>{POLICY_KEYS.map((k) => <option key={k} value={k}>{POLICY_KINDS[k]}</option>)}</Select>
        </Field>
        {box("company", "Insurance company", policy?.company ?? "", POLICY_LIMITS.company)}
        {box("number", "Policy number", policy?.number ?? "", POLICY_LIMITS.number)}
        {box("agent", "Agent", policy?.agent ?? "", POLICY_LIMITS.agent)}
        {box("claim_phone", "Claim phone", policy?.claimPhone ?? "", POLICY_LIMITS.phone, "tel")}
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue={policy?.horseId ?? ""}>
            <option value="">No one horse</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        {amount("covers", "Covers up to ($)", policy?.coversCents)}
        {amount("deductible", "Deductible ($)", policy?.deductibleCents)}
        {amount("premium", "Premium ($)", policy?.premiumCents)}
        {day("starts", "Starts", policy?.starts)}
        {day("ends", "Ends", policy?.ends)}
      </div>
      <Field label="Notes" htmlFor={`${id}-notes`} hint="Never type a card or bank number."><TextArea id={`${id}-notes`} name="notes" maxLength={WORDS.notes} defaultValue={policy?.notes ?? ""} aria-describedby={`${id}-notes-hint`} /></Field>
    </SaveForm>
  );
}

export function PolicySheet({ policy, barnId, horses, about }: { policy?: PolicyValues; barnId: string | null; horses: HorseChoice[]; about?: string }) {
  return (
    <Sheet label={policy ? <>Change<span className="sr-only" data-no-translate>: {about}</span></> : "Add a policy"} title={policy ? "Change this policy" : "Add a policy"} icon={policy ? "pencil" : "plus"} variant={policy ? "secondary" : "primary"}>
      <PolicyFields policy={policy} barnId={barnId} horses={horses} />
    </Sheet>
  );
}

function ClaimFields({ policyId, claim, today }: { policyId: string; claim?: Claim; today: string }) {
  const id = useId();
  return (
    <SaveForm action={claimSaveAction} name={claim ? "Change this claim" : "Add a claim"} label={claim ? "Save changes" : "Add claim"}>
      {claim ? <input type="hidden" name="id" value={claim.id} /> : <input type="hidden" name="policy" value={policyId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day it happened" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required max={today} defaultValue={claim?.day ?? today} /></Field>
        <Field label="Where it stands" htmlFor={`${id}-status`}>
          <Select id={`${id}-status`} name="status" defaultValue={claim?.status ?? "open"}>{CLAIM_KEYS.map((k) => <option key={k} value={k}>{CLAIM_STATUS[k]}</option>)}</Select>
        </Field>
        <Field label="Amount claimed ($)" htmlFor={`${id}-asked`}><TextInput id={`${id}-asked`} name="asked" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(claim?.askedCents)} /></Field>
        <Field label="Amount they paid ($)" htmlFor={`${id}-paid`}><TextInput id={`${id}-paid`} name="paid" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(claim?.paidCents)} /></Field>
      </div>
      <Field label="What happened" htmlFor={`${id}-what`}><TextArea id={`${id}-what`} name="what" required maxLength={POLICY_LIMITS.claim} defaultValue={claim?.what ?? ""} /></Field>
    </SaveForm>
  );
}

export function ClaimSheet({ policyId, claim, today, about }: { policyId: string; claim?: Claim; today: string; about: string }) {
  return (
    <Sheet label={<>{claim ? "Change claim" : "Add a claim"}<span className="sr-only" data-no-translate>: {about}</span></>} title={claim ? "Change this claim" : "Add a claim"} icon={claim ? "pencil" : "plus"} variant="secondary">
      <ClaimFields policyId={policyId} claim={claim} today={today} />
    </Sheet>
  );
}

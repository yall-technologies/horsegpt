"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Sheet } from "@/components/care/sheet";
import { boxAmount, SaveForm } from "@features/money";
import { claimSaveAction } from "../actions/claim-save-action";
import { BOXES } from "../config/cover-limits";
import { CLAIM_KEYS, CLAIM_STATUS, type Claim } from "../domain/policy";

function ClaimFields({ policyId, claim, today }: { policyId: string; claim?: Claim; today: string }) {
  const id = useId();
  return (
    <SaveForm action={claimSaveAction} name={claim ? "Change this claim" : "Add a claim"} label={claim ? "Save changes" : "Add claim"}>
      {claim ? <input type="hidden" name="id" value={claim.id} /> : <input type="hidden" name="policy" value={policyId} />}
      <Field label="What happened" htmlFor={`${id}-what`}><TextArea id={`${id}-what`} name="what" required maxLength={BOXES.claim} defaultValue={claim?.what ?? ""} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day it happened" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required max={today} defaultValue={claim?.day ?? today} /></Field>
        <Field label="Where it stands" htmlFor={`${id}-status`}>
          <Select id={`${id}-status`} name="status" defaultValue={claim?.status ?? "open"}>{CLAIM_KEYS.map((k) => <option key={k} value={k}>{CLAIM_STATUS[k]}</option>)}</Select>
        </Field>
        <Field label="Claim number" htmlFor={`${id}-no`}><TextInput id={`${id}-no`} name="claim_no" maxLength={BOXES.number} autoComplete="off" defaultValue={claim?.number ?? ""} /></Field>
        <Field label="Amount claimed ($)" htmlFor={`${id}-asked`}><TextInput id={`${id}-asked`} name="asked" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(claim?.askedCents)} /></Field>
        <Field label="Amount they paid ($)" htmlFor={`${id}-paid`}><TextInput id={`${id}-paid`} name="paid" inputMode="decimal" autoComplete="off" defaultValue={boxAmount(claim?.paidCents)} /></Field>
      </div>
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

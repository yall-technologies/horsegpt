"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useId, useState, useTransition } from "react";
import { useSubmit } from "./use-submit";
import { addAlertAction, deleteAlertAction, type ActionResult } from "@/app/(app)/health/actions";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { US_STATES } from "@core/config/states";

export function AlertForm({ today, state }: { today: string; state: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => addAlertAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Add an outbreak alert">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Disease" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="disease" required maxLength={80} autoComplete="off" /></Field>
        <Field label="State" htmlFor={`${id}-s`}>
          <Select id={`${id}-s`} name="state" defaultValue={state} required>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
        </Field>
        <Field label="County" htmlFor={`${id}-c`} hint="Optional"><TextInput id={`${id}-c`} name="county" maxLength={80} autoComplete="off" aria-describedby={`${id}-c-hint`} /></Field>
        <Field label="Day reported" htmlFor={`${id}-r`}><TextInput id={`${id}-r`} name="date" type="date" defaultValue={today} max={today} required /></Field>
      </div>
      <Field label="Headline" htmlFor={`${id}-t`}><TextInput id={`${id}-t`} name="title" required maxLength={200} autoComplete="off" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reported by" htmlFor={`${id}-n`} hint="For example the state veterinarian"><TextInput id={`${id}-n`} name="source" required maxLength={120} autoComplete="off" aria-describedby={`${id}-n-hint`} /></Field>
        <Field label="Link to the report" htmlFor={`${id}-u`} hint="Starts with https://"><TextInput id={`${id}-u`} name="url" type="url" required maxLength={500} autoComplete="off" aria-describedby={`${id}-u-hint`} /></Field>
      </div>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Adding..." : "Add alert"}</Button></div>
      <Note r={result} />
    </form>
  );
}

export function RemoveAlert({ id, title }: { id: string; title: string }) {
  const [result, setResult] = useState<ActionResult>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <SureButton variant="ghost" size="sm" disabled={pending} aria-label={`Remove the alert: ${title}`}
        onClick={() => start(async () => { try { setResult(await deleteAlertAction(id)); } catch { setResult({ ok: false, message: "No signal. Nothing was removed." }); } })}>Remove</SureButton>
      {result && !result.ok && <Note r={result} />}
    </>
  );
}

"use client";
import { useActionState, useId } from "react";
import { keepTyped } from "@core/ui/keep-typed";
import { Button } from "@core/ui";
import { Field, FormNote, TextArea, TextInput } from "@/components/care/fields";
import { signSaveAction } from "../actions/sign-save-action";
import { templateSaveAction } from "../actions/template-save-action";
import { BOXES } from "../config/limits";
import type { StateSign } from "../data/state-signs";
import type { Template } from "../domain/template";

const ROWS = 12;
/** Admin: one contract's name and wording, and the day an attorney read it. */
export function TemplateForm({ t }: { t: Template }) {
  const [r, run, pending] = useActionState(templateSaveAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3" aria-label={`Change ${t.name}`}>
      <input type="hidden" name="key" value={t.key} />
      <Field label="Name" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="name" defaultValue={t.name} maxLength={BOXES.name} required /></Field>
      <Field label="What it's for" htmlFor={`${id}-s`}><TextInput id={`${id}-s`} name="summary" defaultValue={t.summary} maxLength={BOXES.line} required /></Field>
      <Field label="Wording" htmlFor={`${id}-b`} hint={`Blanks you can use: ${t.fields.map((f) => `{${f.key}}`).join(" ")}`}><TextArea id={`${id}-b`} name="body" rows={ROWS} defaultValue={t.body} maxLength={BOXES.body} required aria-describedby={`${id}-b-hint`} /></Field>
      <Field label="Day an attorney read this wording" htmlFor={`${id}-a`} hint="Empty means draft, and the paper says so. New wording is a draft again."><TextInput id={`${id}-a`} type="date" name="attorney_ok_on" defaultValue={t.attorney_ok_on ?? ""} aria-describedby={`${id}-a-hint`} /></Field>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="enabled" value="1" defaultChecked={t.enabled} className="h-6 w-6 shrink-0" /><span>Members can start this paper</span></label>
      <Reason id={id} pending={pending} />
      <FormNote result={r} />
    </form>
  );
}
/** Admin: one state's law and the exact words of its sign. */
export function SignTextForm({ s }: { s: StateSign }) {
  const [r, run, pending] = useActionState(signSaveAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3" aria-label={`Change ${s.name}`}>
      <input type="hidden" name="state" value={s.state} />
      <Field label="The law" htmlFor={`${id}-c`}><TextInput id={`${id}-c`} name="cite" defaultValue={s.cite ?? ""} maxLength={BOXES.line} /></Field>
      <Field label="Page the wording was read on" htmlFor={`${id}-u`}><TextInput id={`${id}-u`} type="url" name="source_url" defaultValue={s.source_url ?? ""} maxLength={BOXES.link} /></Field>
      <Field label="The sign, word for word" htmlFor={`${id}-t`}><TextArea id={`${id}-t`} name="sign_text" defaultValue={s.sign_text ?? ""} maxLength={BOXES.sign} /></Field>
      <Field label="Day it was read" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} type="date" name="checked_on" defaultValue={s.checked_on ?? ""} /></Field>
      <Reason id={id} pending={pending} />
      <FormNote result={r} />
    </form>
  );
}
const Reason = ({ id, pending }: { id: string; pending: boolean }) => (
  <>
    <Field label="Why" htmlFor={`${id}-r`} hint="Goes in the audit log."><TextInput id={`${id}-r`} name="reason" maxLength={BOXES.reason} required aria-describedby={`${id}-r-hint`} /></Field>
    <div><Button type="submit" disabled={pending}>Save</Button></div>
  </>
);

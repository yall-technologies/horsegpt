"use client";
import { useActionState } from "react";
import { keepTyped } from "@core/ui/keep-typed";
import { Button, ConfirmButton } from "@core/ui";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { PersonPicker } from "@/components/people/person-picker";
import { handSignedAction } from "../actions/hand-signed-action";
import { paperOffAction } from "../actions/paper-off-action";
import { paperSendAction } from "../actions/paper-send-action";

export function SendForm({ paper, words }: { paper: string; words: string }) {
  const [r, run, pending] = useActionState(paperSendAction, null);
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="paper" value={paper} />
      <input type="hidden" name="words" value={words} />
      <PersonPicker idPrefix="paper-send" label="Who signs with you" hint="Search for a member by name." />
      <div><Button type="submit" disabled={pending}>Send to read and sign</Button></div>
      <FormNote result={r} />
    </form>
  );
}
export function HandSignedForm({ paper, today }: { paper: string; today: string }) {
  const [r, run, pending] = useActionState(handSignedAction, null);
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="paper" value={paper} />
      <Field label="Day it was signed" htmlFor="hand-on"><TextInput id="hand-on" type="date" name="on" defaultValue={today} max={today} required /></Field>
      <div><ConfirmButton className="btn btn-secondary" label="Mark as signed on paper" confirmLabel="Yes, both sides signed" disabled={pending} /></div>
      <FormNote result={r} />
    </form>
  );
}
export function OffForm({ paper, sent }: { paper: string; sent: boolean }) {
  const [r, run, pending] = useActionState(paperOffAction, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="paper" value={paper} />
      <div><ConfirmButton label={sent ? "Call off this paper" : "Delete this draft"} confirmLabel={sent ? "Yes, call it off" : "Yes, delete it"} disabled={pending} /></div>
      <FormNote result={r} />
    </form>
  );
}

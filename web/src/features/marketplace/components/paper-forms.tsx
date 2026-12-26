"use client";
import { useActionState } from "react";
import { Button, ConfirmButton } from "@core/ui";
import { Field, FormNote, TextArea, TextInput } from "@/components/care/fields";
import { paperSign } from "../actions/paper-sign";
import { paperTerms } from "../actions/paper-terms";
import { TEXT } from "../domain/form";

export function SignForm({ paper, words }: { paper: string; words: string }) {
  const [r, run, pending] = useActionState(paperSign, null);
  return (
    <form action={run} className="grid gap-2">
      <input type="hidden" name="paper" value={paper} />
      <input type="hidden" name="words" value={words} />
      <Field label="Type your first and last name" htmlFor="sign-name" hint="Typing your name signs the paper as it reads now.">
        <TextInput id="sign-name" name="name" required maxLength={TEXT.line} autoComplete="name" />
      </Field>
      <div><ConfirmButton className="btn btn-primary" label="Sign" confirmLabel="Yes, sign it" disabled={pending} /></div>
      <FormNote result={r} />
    </form>
  );
}

export function TermsForm({ paper, terms, liens }: { paper: string; terms: string; liens: string }) {
  const [r, run, pending] = useActionState(paperTerms, null);
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Change the terms or liens</summary>
      <form action={run} className="grid gap-2 pt-2">
        <input type="hidden" name="paper" value={paper} />
        <p>Saving a change clears both signatures.</p>
        <Field label="Agreed terms" htmlFor="paper-terms"><TextArea id="paper-terms" name="terms" defaultValue={terms} maxLength={TEXT.body + TEXT.body} /></Field>
        <Field label="Liens" htmlFor="paper-liens" hint="Money still owed on it, and to whom. Leave empty if none."><TextArea id="paper-liens" name="liens" defaultValue={liens} maxLength={TEXT.long} /></Field>
        <div><Button type="submit" disabled={pending}>Save the change</Button></div>
        <FormNote result={r} />
      </form>
    </details>
  );
}

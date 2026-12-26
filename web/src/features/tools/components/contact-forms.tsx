"use client";
import { useId, useState } from "react";
import { saveContactAction } from "../actions/save-contact";
import { LONGEST } from "../domain/form";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { keepTyped } from "@core/ui/keep-typed";
import { useToolAction } from "./use-tool-action";

type Contact = { id: string; name: string; relation: string | null; phone: string };

// Add or edit one emergency contact.
export function ContactForm({ contact }: { contact?: Contact }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const [result, action, pending] = useToolAction(saveContactAction, () => { if (!contact) setFormKey((k) => k + 1); });
  return (
    <div className="grid gap-3">
      <form action={action} onSubmit={keepTyped(action)} className="grid gap-3" key={formKey}>
        {contact && <input type="hidden" name="id" value={contact.id} />}
        <div className="grid items-start gap-3 md:grid-cols-3">
          <Field label="Name" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="name" defaultValue={contact?.name} maxLength={LONGEST.name} required autoComplete="off" /></Field>
          <Field label="Phone" htmlFor={`${id}-p`}><TextInput id={`${id}-p`} name="phone" type="tel" inputMode="tel" defaultValue={contact?.phone} maxLength={LONGEST.phone} required autoComplete="off" /></Field>
          <Field label="Who they are (optional)" htmlFor={`${id}-r`} hint="Owner, spouse, barn manager…"><TextInput id={`${id}-r`} name="relation" defaultValue={contact?.relation ?? ""} maxLength={LONGEST.relation} autoComplete="off" aria-describedby={`${id}-r-hint`} /></Field>
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">{pending ? "Saving…" : contact ? "Save changes" : "Add contact"}</Button>
      </form>
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </div>
  );
}

export function ContactEdit({ contact }: { contact: Contact }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" icon="pencil" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Close" : "Edit"}<span className="sr-only"> {contact.name}</span></Button>
      {open && <div className="order-last basis-full"><ContactForm contact={contact} /></div>}
    </>
  );
}

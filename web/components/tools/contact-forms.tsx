"use client";
import { useId, useState } from "react";
import { saveContactAction } from "@/app/(app)/tools/actions";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui/button";
import { useToolAction } from "./use-tool-action";

// Add or edit one emergency contact.
export function ContactForm({ contact, onDone }: { contact?: { id: string; name: string; relation: string | null; phone: string }; onDone?: () => void }) {
  const id = useId();
  const [formKey, setFormKey] = useState(0);
  const [result, action, pending] = useToolAction(saveContactAction, () => { if (!contact) setFormKey((k) => k + 1); onDone?.(); });
  return (
    <form action={action} className="grid gap-3" key={formKey}>
      {contact && <input type="hidden" name="id" value={contact.id} />}
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="Name" htmlFor={`${id}-n`}><TextInput id={`${id}-n`} name="name" defaultValue={contact?.name} maxLength={80} required autoComplete="off" /></Field>
        <Field label="Phone" htmlFor={`${id}-p`}><TextInput id={`${id}-p`} name="phone" type="tel" inputMode="tel" defaultValue={contact?.phone} maxLength={25} required autoComplete="off" /></Field>
        <Field label="Who they are (optional)" htmlFor={`${id}-r`} hint="Owner, spouse, barn manager…"><TextInput id={`${id}-r`} name="relation" defaultValue={contact?.relation ?? ""} maxLength={40} autoComplete="off" aria-describedby={`${id}-r-hint`} /></Field>
      </div>
      <Button type="submit" variant="primary" size="sm" disabled={pending} className="justify-self-start">{pending ? "Saving…" : contact ? "Save changes" : "Add contact"}</Button>
      <FormNote result={result ? { ok: result.ok, message: result.message } : null} />
    </form>
  );
}

export function ContactEdit({ contact }: { contact: { id: string; name: string; relation: string | null; phone: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" icon="pencil" onClick={() => setOpen(!open)} aria-expanded={open}>Edit<span className="sr-only"> {contact.name}</span></Button>
      {open && <div className="basis-full"><ContactForm contact={contact} onDone={() => setOpen(false)} /></div>}
    </>
  );
}
